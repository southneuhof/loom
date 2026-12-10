import { computed, onScopeDispose, ref, shallowRef, useId, watch } from 'vue'
import type { FormDefinition, FormValidationTrigger } from './contracts'
import type { SchemaIssue } from '../contracts/results'
import type { SchemaParseResult } from '../schemas/contracts'
import { arrayRowIndex, remapArrayPath, type FormArrayContext } from './arrayField'
import { createDerivedRuntime } from './behavior'
import { cloneRecord, equalValue, isPlainRecord, mergeInputValues, snapshotDraft, snapshotEditable } from './draftValues'
import { fieldKeys, fieldPatch, formFieldValue } from './fieldBinding'
import { allIssues, indexIssues, issueKey, pathKey, remapIssues, type FormPath, type IssueIndex, type IssueSource } from './issues'
import { createFormOutputs } from './outputs'
import { formDefaults, resolveForm } from './resolveForm'
import { activeValidators, validateDraft } from './draftValidation'

interface DraftState {
  readonly values: Record<string, unknown>
  readonly issues: IssueIndex
  readonly touched: ReadonlyMap<string, FormPath>
}

function cleanState(values: Record<string, unknown>): DraftState {
  return { values, issues: new Map(), touched: new Map() }
}

export function useFormDraft<TInput extends object, TOutput extends object, TResult, TKeys extends string, TContext extends object, TFields extends object>(options: {
  definition: () => FormDefinition<TInput, TOutput, TResult, TKeys, TContext, TFields>
  context: () => TContext
  initial: () => readonly (object | undefined)[]
  disabled: () => boolean
  blurEnabled?: () => boolean
  onInvalidate?: () => void
}) {
  const publications = createFormOutputs()
  const outputGeneration = ref(0)
  const resolved = resolveForm<TInput, TOutput, TResult, TKeys, TContext, TFields>({
    definition: options.definition,
    context: options.context,
    outputs: publications.outputs,
  })
  const { runtime } = resolved
  const formId = `form-${useId()}`

  function resolve(values: object, retainLoaders = true) {
    const generation = outputGeneration.value
    return resolved.fieldsFor(values, (output, value) => {
      if (generation === outputGeneration.value) publications.publish(output, value)
    }, retainLoaders)
  }

  function defaultsFor(sources: readonly (object | undefined)[]) {
    const seed = mergeInputValues(runtime.value.inputKeys, sources)
    return formDefaults(resolve(seed), sources)
  }

  const initial = options.initial()
  let defaults = defaultsFor(initial)
  const baseline = shallowRef(mergeInputValues(runtime.value.inputKeys, [defaults, ...initial]))
  const state = shallowRef(cleanState(baseline.value))
  const values = computed(() => state.value.values)
  const draft = computed(() => snapshotDraft<TInput>(values.value))
  const dirty = computed(() => !equalValue(values.value, baseline.value))
  const fields = computed(() => resolve(values.value))
  const fieldMap = computed(() => new Map<string, (typeof fields.value)[number]>(fields.value.map((field) => [field.key, field])))
  const visibleFields = computed(() => fields.value.filter((field) => field.visible))
  const visibleKeys = computed(() => new Set<string>(visibleFields.value.map((field) => field.key)))
  const fieldOwners = computed(() => new Map(fields.value.flatMap((field) => fieldKeys(field.key, field).map((key) => [key, field.key] as const))))
  const edited = new Set<string>()
  const controlGenerations = ref(new Map<string, number>())
  const attempted = ref(false)
  const editVersion = ref(0)
  const validation = shallowRef<{ controller: AbortController; paths: ReadonlySet<string> }>()
  const validating = computed(() => validation.value !== undefined)

  function cancelValidation() {
    validation.value?.controller.abort()
    validation.value = undefined
    options.onInvalidate?.()
  }

  function clearOutputs() {
    outputGeneration.value += 1
    publications.clear()
  }

  function replaceBaseline(sources: readonly (object | undefined)[], mode: 'replace' | 'unedited' | 'initialize' | 'controlled' = 'replace') {
    if (mode === 'initialize') defaults = defaultsFor(sources)
    const next = mergeInputValues(runtime.value.inputKeys, [defaults, ...sources])
    baseline.value = next
    if (mode === 'unedited') {
      const merged = { ...next }
      for (const key of edited) {
        if (Object.hasOwn(values.value, key)) merged[key] = values.value[key]
        else delete merged[key]
      }
      state.value = { ...state.value, values: merged }
    } else if (mode === 'controlled') {
      const previous = state.value
      const changed = new Set<string>(fields.value.filter((field) =>
        !equalValue(formFieldValue(field.key, field, previous.values), formFieldValue(field.key, field, next)),
      ).map((field) => field.key))
      const issues = indexIssues(previous.issues, (issue) => issue.source !== 'control' || changed.has(String(issue.path[0])))
      const touched = new Map([...previous.touched].filter(([, path]) => !changed.has(String(path[0]))))
      state.value = { values: next, issues, touched }
      edited.clear()
      if (!issues.size) attempted.value = false
    } else {
      state.value = cleanState(next)
      edited.clear()
      attempted.value = false
    }
    cancelValidation()
  }

  function reset() {
    const next = new Map(controlGenerations.value)
    for (const { path: [key], source } of allIssues(state.value.issues)) {
      if (source === 'control' && typeof key === 'string') next.set(key, (controlGenerations.value.get(key) ?? 0) + 1)
    }
    controlGenerations.value = next
    clearOutputs()
    state.value = cleanState(baseline.value)
    edited.clear()
    attempted.value = false
    cancelValidation()
  }

  function controlValue(key: string) {
    const field = fieldMap.value.get(key)
    return field ? formFieldValue(key, field, values.value) : snapshotEditable(values.value[key])
  }

  function applyPatch(patch: Record<string, unknown>, next: DraftState): void {
    const changed = Object.entries(patch).some(([key, value]) => !equalValue(values.value[key], value))
    state.value = changed ? { ...next, values: { ...values.value, ...patch } } : next
    cancelValidation()
    if (changed) editVersion.value += 1
  }

  function setValue(key: string, value: unknown) {
    const field = fieldMap.value.get(key)
    if (!field && !runtime.value.inputKeys.includes(key)) {
      throw new Error(`[loom][FORM_FIELD_UNKNOWN] Form field "${key}" is not in the schema input.`)
    }
    if (field?.behavior?.derived) return
    const patch = field ? fieldPatch(key, field, value) : { [key]: snapshotEditable(value) }
    Object.keys(patch).forEach((name) => edited.add(name))
    const changedKeys = new Set(Object.keys(patch).filter((name) => !equalValue(values.value[name], patch[name])))
    const issues = indexIssues(state.value.issues, (issue) => (
      (issue.source === 'control' && issue.path.length === 1 && issue.path[0] === key)
      || (issue.source === 'server' && changedKeys.has(String(issue.path[0])))
    ))
    applyPatch(patch, { ...state.value, issues })
  }

  const derived = createDerivedRuntime({
    fields: () => fields.value,
    draft: () => values.value,
    context: options.context,
    write: (patch) => {
      for (const key of Object.keys(patch)) edited.delete(key)
      const keys = new Set(Object.keys(patch))
      const owners = new Set([...keys].map((key) => fieldOwners.value.get(key) ?? key))
      const issues = indexIssues(state.value.issues, (issue) => (
        (issue.source === 'control' && issue.path.length === 1 && owners.has(String(issue.path[0])))
        || (issue.source === 'server' && keys.has(String(issue.path[0])))
      ))
      applyPatch(patch, { ...state.value, issues })
    },
  })

  function ownerPath(issue: SchemaIssue, source: IssueSource): FormPath {
    const [key, row, ...rest] = issue.path
    if (source === 'control' || typeof key !== 'string') return issue.path
    const owner = fieldOwners.value.get(key) ?? key
    const index = fieldMap.value.get(owner)?.renderer === 'table' ? arrayRowIndex(row) : undefined
    if (index !== undefined) return [owner, index, ...rest]
    return owner === key ? issue.path : [owner, ...issue.path.slice(1)]
  }

  const issues = computed<readonly SchemaIssue[]>(() => allIssues(state.value.issues).flatMap(({ source, ...issue }) => {
    const path = ownerPath(issue, source)
    const key = path[0]
    if (source === 'control' && (typeof key !== 'string' || !visibleKeys.value.has(key))) return []
    if (key !== undefined && !attempted.value && !state.value.touched.has(pathKey(path)) && !state.value.touched.has(pathKey([key]))) return []
    return [{ ...issue, path }]
  }))

  function setIssues(source: 'schema' | 'server', issues: readonly SchemaIssue[]) {
    state.value = { ...state.value, issues: indexIssues(state.value.issues, (issue) => issue.source === source, issues.map((issue) => ({ ...issue, path: [...issue.path], source }))) }
  }

  function setControlError(path: FormPath, message: string | undefined) {
    if (!fieldMap.value.has(String(path[0]))) {
      throw new Error(`[loom][FORM_FIELD_UNKNOWN] Form field "${path.join('.')}" is not selected.`)
    }
    const key = issueKey('control', path)
    if (state.value.issues.get(key)?.[0]?.message === message) return
    const issues = new Map(state.value.issues)
    if (message === undefined) issues.delete(key)
    else issues.set(key, [{ source: 'control', path: [...path], message }])
    state.value = { ...state.value, issues }
    cancelValidation()
  }

  watch(visibleKeys, (current, previous) => {
    const hidden = [...previous].filter((key) => !current.has(key))
    if (!hidden.length) return
    state.value = { ...state.value, issues: indexIssues(state.value.issues, (issue) => issue.source === 'control' && hidden.includes(String(issue.path[0]))) }
  }, { flush: 'post' })

  async function validate(trigger: FormValidationTrigger = 'submit', field?: string, overrides?: object): Promise<SchemaParseResult<TOutput>> {
    validation.value?.controller.abort()
    const controller = new AbortController()
    const configuration = resolved.configuration.value
    const validators = activeValidators(configuration.definition.validators, trigger)
    const paths = new Set(validators.flatMap((validator) => validator.path?.length ? [String(validator.path[0])] : []))
    if (field !== undefined) paths.add(field)
    validation.value = { controller, paths }
    try {
      const snapshot = overrides === undefined ? values.value : { ...values.value, ...cloneRecord(overrides) }
      const configured = snapshot === values.value ? fields.value : resolve(snapshot, false)
      const visible = new Set<string>(configured.filter((field) => field.visible).map(({ key }) => key))
      const controls = allIssues(state.value.issues).flatMap(({ source, ...issue }) =>
        source === 'control' && visible.has(String(issue.path[0])) ? [issue] : [])
      if (controls.length) {
        setIssues('schema', [])
        return { success: false, issues: controls }
      }
      const selectedFields = configured === fields.value ? configured : [...fields.value, ...configured]
      const selected = new Set(selectedFields.flatMap((field) => fieldKeys(field.key, field)))
      for (const field of configured) {
        if (field.visible) for (const key of fieldKeys(field.key, field)) selected.delete(key)
      }
      const result = await validateDraft({
        runtime: runtime.value,
        values: snapshot,
        omit: selected,
        validators,
        initial: baseline.value,
        context: options.context(),
        field,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return { success: false, issues: [] }
      setIssues('schema', result.success ? [] : result.issues)
      return result
    } catch (error) {
      if (controller.signal.aborted) return { success: false, issues: [] }
      const failure: SchemaIssue = { path: [], message: error instanceof Error ? error.message : 'Validation failed unexpectedly.', kind: 'operational' }
      setIssues('schema', [failure])
      return { success: false, issues: [failure] }
    } finally {
      if (validation.value?.controller === controller) validation.value = undefined
    }
  }

  function touch(path: FormPath) {
    state.value = { ...state.value, touched: new Map(state.value.touched).set(pathKey(path), path) }
    derived.settle()
    if (options.blurEnabled?.() !== false) void validate('blur', String(path[0]))
  }

  const arrayFields: FormArrayContext = {
    disabled: computed(options.disabled),
    id: (path) => `${formId}-field-${path.map((part) => String(part).replaceAll('%', '%25').replaceAll('.', '%2E')).join('.')}`,
    issue: (path) => issues.value.find((issue) => pathKey(issue.path) === pathKey(path))?.message,
    touch,
    setError: setControlError,
    update: (key, rows, previousIndices, changedIndex) => {
      const field = fieldMap.value.get(key)
      if (!field || field.behavior?.derived) return
      const previousRows = controlValue(key)
      const oldRow = changedIndex !== undefined && Array.isArray(previousRows) ? previousRows[changedIndex] : undefined
      const newRow = changedIndex !== undefined ? rows[changedIndex] : undefined
      const patch = fieldPatch(key, field, rows)
      const keys = new Set(Object.keys(patch))
      const remap = (path: FormPath) => keys.has(String(path[0])) || path[0] === key
        ? remapArrayPath(path, String(path[0]), previousIndices)
        : path
      const issues = remapIssues(state.value.issues, (issue) => {
        const path = remap(issue.path)
        if (!path || changedIndex === undefined || path[1] !== changedIndex || (!keys.has(String(path[0])) && path[0] !== key)) return path
        const member = path[2]
        if (isPlainRecord(oldRow) && newRow && member !== undefined && !equalValue(Reflect.get(oldRow, member), Reflect.get(newRow, member))) return undefined
        return path
      })
      const touched = new Map([...state.value.touched.values()].flatMap((path) => {
        const next = remap(path)
        return next ? [[pathKey(next), next] as const] : []
      }))
      keys.forEach((name) => edited.add(name))
      applyPatch(patch, { ...state.value, issues, touched })
    },
  }

  onScopeDispose(() => {
    validation.value?.controller.abort()
    clearOutputs()
  })

  return {
    draft, values, dirty, runtime, fields, visibleFields, visibleKeys, issues, validating, formId, arrayFields, editVersion,
    outputs: publications.outputs,
    start: derived.start,
    settle: derived.settle,
    clearOutputs, replaceBaseline, reset, validate, setValue, controlValue,
    fieldFor: (key: string) => fieldMap.value.get(key),
    touch: (key: string) => touch([key]),
    touchedField: (key: string) => state.value.touched.has(pathKey([key])),
    validatingField: (key: string) => {
      const paths = validation.value?.paths
      const field = fieldMap.value.get(key)
      return paths !== undefined && (paths.has(key) || Boolean(field && fieldKeys(key, field).some((name) => paths.has(name))))
    },
    issueFor: (key: string) => issues.value.find((issue) => issue.path[0] === key)?.message,
    setControlError: (key: string, message: string | undefined) => setControlError([key], message),
    setServerIssues: (issues: readonly SchemaIssue[]) => setIssues('server', issues),
    controlGeneration: (key: string) => controlGenerations.value.get(key) ?? 0,
    showIssues: () => { attempted.value = true },
  }
}
