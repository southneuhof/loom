<script
  setup
  lang="ts"
  generic="
    TInput extends object,
    TOutput extends object,
    TResult,
    TKeys extends string = Extract<keyof TInput, string>,
    TContext extends object = Readonly<Record<string, unknown>>,
    TFields extends object = {}
  "
>
import { getOutsideInteractionSelectors } from '../../utilities/outside-interaction'
import { computed, getCurrentInstance, inject, onBeforeUnmount, onBeforeUpdate, ref, useAttrs, watch } from 'vue'
import type { FormDraftSnapshot, FormExposed, FormSubmission } from '../../forms/contracts'
import type { SchemaParseResult } from '../../schemas/contracts'
import type { SubmitError } from '../../contracts/results'
import type { DialogFormCloseContext, DialogFormCloseReason, DialogFormProps, DialogFormSlots, FormProps } from '../../forms/props'
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@southneuhof/loom-m3-vue'
import Form from '../core/Form.vue'
import { defaultDataAdapter, frameworkAdaptersKey, normalizeWriteError } from '../../adapters/projectAdapters'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<DialogFormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>>(), {
  closeOnSubmitted: true,
})
const slots = defineSlots<DialogFormSlots<TInput, TKeys, TOutput, TResult, TContext>>()
const emit = defineEmits<{
  (event: 'update:modelValue', value: FormDraftSnapshot<TInput>): void
  (event: 'submitted', submission: FormSubmission<TOutput, TResult>): void
  (event: 'error', error: SubmitError): void
  (event: 'reset'): void
  (event: 'update:open', value: boolean): void
  (event: 'open'): void
  (event: 'close'): void
}>()

const instance = getCurrentInstance()
const attrs = useAttrs()
const form = ref<FormExposed<TInput, TOutput, TResult, TContext> | null>(null)
const localOpen = ref(false)
const checkingClose = ref(false)
const formMountGeneration = ref(0)
const dialogGeneration = ref(0)
const hasOpenModel = ref(hasCurrentProp('open'))
const hasDraftModel = ref(hasCurrentProp('modelValue'))
let closeOwnership = 0
let submitGeneration = 0
const uiDefaults = useFrameworkUiDefaults()
const dataAdapter = inject(frameworkAdaptersKey, null)?.data ?? defaultDataAdapter

function hasCurrentProp(name: string): boolean {
  const vnodeProps = instance?.vnode.props ?? {}
  const kebab = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
  return Object.hasOwn(vnodeProps, name) || Object.hasOwn(vnodeProps, kebab)
}

const open = computed({
  get: () => (hasOpenModel.value ? props.open === true : localOpen.value),
  set: (value: boolean) => {
    emit('update:open', value)
    if (!hasOpenModel.value) localOpen.value = value
  },
})

function forwardedFormProps(): FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields> {
  const {
    open, title, description, closeOnSubmitted, beforeClose, cancelLabel,
    class: dialogClass, style, modelValue, ...formProps
  } = props
  if (typeof props.submit !== 'function' && !hasDraftModel.value) {
    throw new Error('[loom][FORM_BINDING_REQUIRED] DialogForm requires a function-valued submit prop or a present modelValue prop.')
  }
  return {
    ...Object.fromEntries(Object.entries(attrs).filter(([name]) => name.startsWith('data-'))),
    ...formProps,
    ...(hasDraftModel.value ? { modelValue } : {}),
  } as FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>
}

const formSlotNames = () => Object.keys(slots).filter((name) => name === 'loading' || name === 'load-error' || name.startsWith('input:'))
const dirty = computed(() => form.value?.dirty === true)
const submitting = computed(() => form.value?.submitting === true)
const submitPending = computed(() => form.value?.submitPending === true)
const postWriteError = computed(() => form.value?.postWriteError)
const validating = computed(() => form.value?.validating === true)
const inputPending = computed(() => form.value?.inputPending === true)
const draft = computed(() => form.value?.draft)
const submitLabel = computed(() => props.submitLabel ?? uiDefaults.submitLabel)
const submittingLabel = computed(() => props.submittingLabel ?? submitLabel.value)
const hasSubmit = computed(() => typeof props.submit === 'function')
const cancelDisabled = computed(() => props.disabled === true || submitting.value || submitPending.value || validating.value || checkingClose.value)
const submitDisabled = computed(
  () => props.disabled === true || submitting.value || submitPending.value || postWriteError.value !== undefined || validating.value || inputPending.value || checkingClose.value
)

watch(open, (value, previous) => {
  if (value === previous) return
  dialogGeneration.value += 1
  if (value) formMountGeneration.value += 1
  closeOwnership += 1
  checkingClose.value = false
  if (value) emit('open')
  else emit('close')
})

onBeforeUpdate(() => {
  const nextOpenPresence = hasCurrentProp('open')
  if (nextOpenPresence !== hasOpenModel.value) hasOpenModel.value = nextOpenPresence

  const nextDraftPresence = hasCurrentProp('modelValue')
  if (nextDraftPresence !== hasDraftModel.value) {
    hasDraftModel.value = nextDraftPresence
    formMountGeneration.value += 1
  }
})

onBeforeUnmount(() => {
  dialogGeneration.value += 1
  closeOwnership += 1
  checkingClose.value = false
})

async function requestClose(reason: DialogFormCloseReason): Promise<boolean> {
  if (!open.value || submitting.value || submitPending.value || validating.value || checkingClose.value) return false
  const generation = dialogGeneration.value
  const submittingGeneration = submitGeneration
  const owner = form.value
  const ownership = ++closeOwnership
  checkingClose.value = true
  try {
    const context: DialogFormCloseContext = {
      reason,
      dirty: dirty.value,
      submitting: submitting.value,
      validating: validating.value,
    }
    const approved = props.beforeClose ? await props.beforeClose(context) : true
    if (
      !approved ||
      ownership !== closeOwnership ||
      generation !== dialogGeneration.value ||
      !open.value ||
      form.value !== owner ||
      submittingGeneration !== submitGeneration ||
      submitting.value ||
      submitPending.value ||
      validating.value
    )
      return false
    open.value = false
    return true
  } catch (error) {
    if (ownership === closeOwnership) emit('error', normalizeWriteError(error, props.normalizeError ?? dataAdapter.normalizeError))
    return false
  } finally {
    if (ownership === closeOwnership) checkingClose.value = false
  }
}

function setOpen(value: boolean): void {
  if (value) open.value = true
  else void requestClose('dismiss')
}

function handleDialogModel(value: boolean): void {
  if (value !== open.value) setOpen(value)
}

function handleSubmitted(submission: FormSubmission<TOutput, TResult>, generation: number): void {
  if (generation !== dialogGeneration.value || !open.value) return
  emit('submitted', submission)
  if (props.closeOnSubmitted !== false) open.value = false
}

function submit(options?: Parameters<FormExposed<TInput, TOutput, TResult, TContext>['submit']>[0]): Promise<void> | undefined {
  submitGeneration += 1
  return form.value?.submit(options)
}

function noteSubmit(): void {
  submitGeneration += 1
}

function validate(): Promise<SchemaParseResult<TOutput>> | undefined {
  return form.value?.validate()
}

function reset(): void {
  form.value?.reset()
}

function refresh(): Promise<void> | undefined {
  return form.value?.refresh()
}

defineExpose({
  draft,
  dirty,
  submitting,
  submitPending,
  postWriteError,
  validating,
  inputPending,
  checkingClose,
  validate,
  submit,
  reset,
  refresh,
  requestClose,
})
</script>

<template>
  <Dialog :open="open" @update:open="handleDialogModel">
    <DialogTrigger v-if="$slots.trigger" as-child>
      <slot name="trigger" :disabled="false" :set-open="setOpen" />
    </DialogTrigger>
    <DialogContent
      show-close
      class="w-full min-w-0 max-w-6xl max-h-[95vh]"
      :class="props.class"
      :style="props.style"
      :preserve-outside-interaction="getOutsideInteractionSelectors()"
    >
      <DialogHeader :class="{ 'sr-only': !props.title && !$slots.title && !props.description && !$slots.description }">
        <DialogTitle :class="{ 'sr-only': !props.title && !$slots.title }">
          <slot name="title" :request-close="requestClose">{{ props.title ?? submitLabel }}</slot>
        </DialogTitle>
        <DialogDescription :class="{ 'sr-only': !props.description && !$slots.description }">
          <slot name="description" :request-close="requestClose">{{ props.description }}</slot>
        </DialogDescription>
      </DialogHeader>
      <div class="flex flex-col gap-5">
        <slot name="header" :request-close="requestClose" />

        <Form
          :key="formMountGeneration"
          ref="form"
          v-bind="forwardedFormProps()"
          @submit.capture="noteSubmit"
          @update:model-value="emit('update:modelValue', $event)"
          @submitted="(submission) => handleSubmitted(submission, dialogGeneration)"
          @error="emit('error', $event)"
          @reset="emit('reset')"
        >
          <template v-for="name in formSlotNames()" :key="name" #[name]="slotProps">
            <slot :name="name" v-bind="slotProps" />
          </template>

          <template #actions="slotProps">
            <slot name="actions" v-bind="{ ...slotProps, submit, requestClose }">
              <div class="flex flex-col gap-2 border-t border-outline-variant pt-5 sm:flex-row sm:justify-end">
                <Button type="button" variant="text" class="w-full sm:w-auto" :disabled="cancelDisabled" @click="requestClose('cancel')">
                  {{ props.cancelLabel ?? uiDefaults.cancelLabel }}
                </Button>
                <Button v-if="hasSubmit" type="submit" class="w-full sm:w-auto" :disabled="submitDisabled || slotProps.submitPending || slotProps.inputPending">
                  {{ submitting ? submittingLabel : submitLabel }}
                </Button>
              </div>
            </slot>
          </template>
        </Form>

        <slot name="footer" :request-close="requestClose" />
      </div>
    </DialogContent>
  </Dialog>
</template>
