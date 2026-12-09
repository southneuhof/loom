import { computed, nextTick, onUnmounted, provide, ref, shallowRef, watch } from 'vue'
import { isCancelledError } from '@tanstack/vue-query'
import { toast } from 'vue-sonner'
import type { FormDefinition, FormDraft, FormDraftSnapshot, FormSubmission, FormSubmitOptions } from '../contracts/forms'
import type { RecordLoadContext } from '../contracts/load'
import { WriteRefreshError, type SubmitError } from '../contracts/results'
import { normalizeWriteError, useFrameworkAdapters } from '../adapters/projectAdapters'
import { useLoader } from '../query/loader'
import { stableValue } from '../query/keys'
import { instanceIdentity, recordCacheKey } from '../components/core/useCoreData'
import { formInputPendingKeyOf, provideFormInputPending } from '../components/core/useFormInputState'
import { fieldKeys } from './fieldBinding'
import { cloneRecord, equalValue, mergeInputValues, snapshotEditable } from './draftValues'
import type { FormProps } from './props'
import { useFormDraft } from './useFormDraft'

interface FormSessionEvents<TInput extends object, TOutput extends object, TResult> {
  updateModel: (value: FormDraftSnapshot<TInput>) => void
  submitted: (submission: FormSubmission<TOutput, TResult>) => void
  error: (error: SubmitError) => void
  reset: () => void
}

export function useFormSession<TInput extends object, TOutput extends object, TResult, TKeys extends string, TContext extends object, TFields extends object>(
  props: FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>,
  events: FormSessionEvents<TInput, TOutput, TResult>,
  controlled: boolean,
) {
  if (!props.schema) throw new Error('[loom][FORM_SCHEMA_REQUIRED] Form requires a raw schema.')
  if (typeof props.submit !== 'function' && !controlled) {
    throw new Error('[loom][FORM_BINDING_REQUIRED] Form requires a function-valued submit prop or a present modelValue prop.')
  }

  const adapters = useFrameworkAdapters()
  const inputPendingRegistry = provideFormInputPending()
  provide(formInputPendingKeyOf(), inputPendingRegistry)
  const inputPending = inputPendingRegistry.pending
  const fallbackOwner = instanceIdentity('form')
  const owner = computed(() => props.resource ?? props.namespace ?? fallbackOwner)
  const readKey = computed(() => recordCacheKey(owner.value, props.id, 'form', props.namespace, props.searchParameters ?? {}))
  const loader = useLoader<RecordLoadContext, FormDraft<TInput> | undefined>({
    key: readKey,
    context: computed(() => ({ id: props.id, searchParameters: props.searchParameters ?? {} })),
    load: computed(() => controlled ? undefined : props.load),
    enabled: computed(() => !controlled && props.load !== undefined),
  })
  const { data: loaded, loading, error: loadError } = loader
  const loadedValues = shallowRef<FormDraft<TInput>>()
  const confirmation = shallowRef<{ readonly title: string; readonly message: string }>()
  const submitting = ref(false)
  const submitPending = ref(false)
  const postWriteErrorState = shallowRef<SubmitError>()
  const postWriteError = computed(() => postWriteErrorState.value)
  let sessionGeneration = 0
  let draftRevision = 0
  let mounted = true
  let lastEmittedModel: FormDraftSnapshot<TInput> | undefined
  let activeSubmit: Promise<void> | undefined
  let activeRecovery: { error: SubmitError; target: string; promise: Promise<void> } | undefined
  let resolveConfirmation: ((confirmed: boolean) => void) | undefined
  let mutationSequence = 0
  let activeMutationOwner: number | undefined

  function settleConfirmation(confirmed: boolean): void {
    const resolve = resolveConfirmation
    resolveConfirmation = undefined
    confirmation.value = undefined
    resolve?.(confirmed)
  }

  function abandonSessionWork(): void {
    activeMutationOwner = undefined
    activeSubmit = undefined
    submitting.value = false
    submitPending.value = false
  }

  const draft = useFormDraft<TInput, TOutput, TResult, TKeys, TContext, TFields>({
    definition: (): FormDefinition<TInput, TOutput, TResult, TKeys, TContext, TFields> => ({
      schema: props.schema,
      fields: props.fields,
      sections: props.sections,
      labels: props.labels,
      validators: props.validators,
    }),
    initial: () => [props.initialData, controlled ? props.modelValue : undefined],
    context: () => (props.context ?? {}) as TContext,
    disabled: () => props.disabled === true || submitting.value || submitPending.value,
    blurEnabled: () => !submitPending.value,
    onInvalidate: () => {
      draftRevision += 1
      settleConfirmation(false)
      if (!submitting.value) {
        activeSubmit = undefined
        submitPending.value = false
      }
    },
  })

  function emitModel(): void {
    if (!controlled || !mounted) return
    lastEmittedModel = draft.draft.value
    events.updateModel(lastEmittedModel)
  }

  watch(draft.editVersion, emitModel, { flush: 'sync' })

  function validate() {
    draft.settle()
    return draft.validate()
  }

  async function runSubmit(generation: number, revision: number, submitTarget: FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>['submit'], values?: object, options?: FormSubmitOptions<TInput, TOutput, TResult, TContext>): Promise<void> {
    if (postWriteErrorState.value || !mounted || generation !== sessionGeneration || revision !== draftRevision || props.submit !== submitTarget) return
    draft.setServerIssues([])
    const result = await draft.validate('submit', undefined, values)
    if (!result.success) return
    if (
      !mounted ||
      generation !== sessionGeneration ||
      revision !== draftRevision ||
      props.submit !== submitTarget ||
      postWriteErrorState.value ||
      props.disabled ||
      loading.value ||
      inputPending.value
    )
      return
    const run = options?.run ?? submitTarget
    if (typeof run !== 'function') return
    const request = options?.confirm
    if (request) {
      const accepted = await new Promise<boolean>((resolve) => {
        resolveConfirmation = resolve
        confirmation.value = { ...request }
      })
      if (!accepted || !mounted || generation !== sessionGeneration || revision !== draftRevision || props.submit !== submitTarget || props.disabled || loading.value || postWriteErrorState.value || inputPending.value) return
    }
    const mutationOwner = ++mutationSequence
    activeMutationOwner = mutationOwner
    submitting.value = true
    const accepted = snapshotEditable(result.data) as Readonly<TOutput>
    try {
      const submitted = await run(result.data, { outputs: draft.outputs, context: (props.context ?? {}) as TContext })
      if (mounted && generation === sessionGeneration && activeMutationOwner === mutationOwner) {
        events.submitted({ result: submitted, values: accepted })
      }
    } catch (error) {
      if (!mounted || generation !== sessionGeneration || activeMutationOwner !== mutationOwner) return
      const normalized = normalizeWriteError(error, props.normalizeError ?? adapters.data.normalizeError)
      if (normalized instanceof WriteRefreshError) {
        postWriteErrorState.value = normalized
        toast.warning('Changes saved. Could not refresh the data.')
        events.submitted({ result: normalized.result, values: accepted, refreshError: normalized })
        return
      }
      if (normalized.postWrite === true) postWriteErrorState.value = normalized
      if (normalized.issues) draft.setServerIssues(normalized.issues)
      toast.error(normalized.message)
      events.error(normalized)
    } finally {
      if (mounted && generation === sessionGeneration && activeMutationOwner === mutationOwner) {
        activeMutationOwner = undefined
        submitting.value = false
      }
    }
  }

  function submit(options?: FormSubmitOptions<TInput, TOutput, TResult, TContext>): Promise<void> {
    if (postWriteErrorState.value) return Promise.resolve()
    if (activeSubmit) return activeSubmit
    if (props.disabled || submitting.value || loading.value || inputPending.value) return Promise.resolve()
    draft.settle()
    const generation = sessionGeneration
    const revision = draftRevision
    const submitTarget = props.submit
    draft.showIssues()
    submitPending.value = true
    const values = options?.values === undefined ? undefined : cloneRecord(options.values)
    const selected = options && { ...options, confirm: options.confirm && { ...options.confirm } }
    const attempt = Promise.resolve().then(() => runSubmit(generation, revision, submitTarget, values, selected))
    const ownedAttempt = attempt.finally(async () => {
      if (activeSubmit !== ownedAttempt) return
      activeSubmit = undefined
      submitPending.value = false
      if (draft.issues.value.length > 0) await focusFirstInvalid()
    })
    activeSubmit = ownedAttempt
    return ownedAttempt
  }

  async function focusFirstInvalid(): Promise<void> {
    await nextTick()
    const issue = draft.issues.value.find((entry) => typeof entry.path[0] === 'string' && draft.visibleKeys.value.has(entry.path[0]))
    if (!issue) return
    const element = document.getElementById(draft.arrayFields.id(issue.path)) ?? document.getElementById(draft.arrayFields.id(issue.path.slice(0, 1)))
    const control = element?.matches('input,textarea,select,button,[role="combobox"]') ? element : element?.querySelector<HTMLElement>('input,textarea,select,button,[role="combobox"]')
    element?.scrollIntoView?.({ block: 'nearest' })
    ;(control ?? element)?.focus?.()
  }

  function reset(): void {
    draft.reset()
    emitModel()
    events.reset()
  }

  function recoveryIsCurrent(error: SubmitError, generation: number, target: string): boolean {
    return mounted && generation === sessionGeneration && target === writeTargetSignature.value && postWriteErrorState.value === error
  }

  function refresh(): Promise<void> {
    const confirmedError = postWriteErrorState.value
    if (confirmedError && confirmedError instanceof WriteRefreshError) {
      if (activeRecovery?.error === confirmedError && activeRecovery.target === writeTargetSignature.value) return activeRecovery.promise
      const generation = sessionGeneration
      const target = writeTargetSignature.value
      const recovery = Promise.resolve()
        .then(confirmedError.refresh)
        .then(
          () => {
            if (recoveryIsCurrent(confirmedError, generation, target)) postWriteErrorState.value = undefined
          },
          (error: unknown) => {
            if (recoveryIsCurrent(confirmedError, generation, target) && !isCancelledError(error)) {
              toast.warning('Changes saved. Could not refresh the data.')
            }
          }
        )
      const ownedRecovery = recovery.finally(() => {
        if (activeRecovery?.promise === ownedRecovery) activeRecovery = undefined
      })
      activeRecovery = { error: confirmedError, target, promise: ownedRecovery }
      return ownedRecovery
    }
    if (controlled || props.load === undefined) return Promise.resolve()
    return loader.refresh()
  }

  function applyLoaded(value: FormDraft<TInput> | undefined): void {
    if (controlled || value === undefined || !mounted) return
    loadedValues.value = value
    draft.replaceBaseline([props.initialData, value], 'unedited')
  }

  function emitDefaults(): void {
    if (controlled && !equalValue(draft.values.value, mergeInputValues(draft.runtime.value.inputKeys, [props.modelValue]))) nextTick(emitModel)
  }

  watch(loaded, applyLoaded, { immediate: true })
  watch(() => props.initialData, (value) => {
    if (!controlled) draft.replaceBaseline([value, loadedValues.value], 'unedited')
  }, { deep: true })
  watch(() => props.modelValue, (value) => {
    if (!controlled) return
    if (lastEmittedModel && equalValue(value, lastEmittedModel) && equalValue(value, draft.values.value)) return
    draft.replaceBaseline([props.initialData, value], 'controlled')
  }, { deep: true })

  watch(() => props.submit, () => settleConfirmation(false), { flush: 'sync' })
  const keySignature = computed(() => JSON.stringify(draft.fields.value.map((field) => [field.key, fieldKeys(field.key, field)])))
  const writeTargetSignature = computed(() => JSON.stringify(stableValue([props.resource, props.id])))
  watch(writeTargetSignature, () => {
    postWriteErrorState.value = undefined
  })
  const identitySignature = computed(() => JSON.stringify(readKey.value))
  watch([() => props.schema, keySignature, identitySignature], ([, , identity], [, , previousIdentity]) => {
    sessionGeneration += 1
    abandonSessionWork()
    draft.clearOutputs()
    loadedValues.value = undefined
    draft.replaceBaseline([props.initialData, controlled ? props.modelValue : undefined], 'initialize')
    if (identity === previousIdentity) applyLoaded(loaded.value)
    emitDefaults()
  })

  onUnmounted(() => {
    mounted = false
    sessionGeneration += 1
    settleConfirmation(false)
    abandonSessionWork()
  })

  draft.start()
  emitDefaults()
  return {
    draft, confirmation, settleConfirmation, submitting, submitPending, inputPending, postWriteError,
    loading, loadError, validate, submit, reset, refresh,
  }
}
