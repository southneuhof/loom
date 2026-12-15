import { computed, nextTick, watch, type Ref } from 'vue'
import type { SchemaIssue } from '../../contracts/results'
import type { FormDraftSnapshot } from '../../forms/contracts'
import { equalValue, snapshotDraft } from '../../forms/draft'
import { useFormDraft } from '../../forms/useFormDraft'
import type { QueryValues } from '../../query/contracts'
import { coerceQueryValues } from '../../query/namespace'
import type { SchemaParseResult } from '../../schemas/contracts'
import { collectionDefaults } from '../core/useCollection'
import type { ListFilterField, ListFilterFieldOption, ListFilters } from './contracts'

export interface FilterSlotProps<I extends object, O extends object> {
  draft: FormDraftSnapshot<I>
  issues: readonly SchemaIssue[]
  validating: boolean
  setValue: <K extends Extract<keyof I, string>>(key: K, value: I[K]) => void
  validate: () => Promise<SchemaParseResult<O> | undefined>
  reset: () => Promise<void>
  setError: (key: Extract<keyof I, string>, message: string | undefined) => void
  errorFor: (key: Extract<keyof I, string>) => string | undefined
  touched: (key: Extract<keyof I, string>) => boolean
  touch: (key: Extract<keyof I, string>) => void
  field: <K extends Extract<keyof I, string>>(key: K) => ListFilterField<I[K]>
}

function filterOptions(data: unknown): ListFilterFieldOption[] {
  if (!Array.isArray(data)) return []
  return data.flatMap(item => {
    if (typeof item === 'string' || typeof item === 'number') return [{ id: String(item), label: String(item) }]
    if (!item || typeof item !== 'object') return []
    const id = item.id ?? item.value
    return id == null ? [] : [{ id: String(id), label: String(item.label ?? item.name ?? item.title ?? id) }]
  })
}

export function useListFilters<Q extends object, I extends object, C extends object, O extends Partial<Q>>(
  definition: () => ListFilters<Q, I, C, O> | undefined,
  table: Ref<{ context?: C; defaultPageSize?: number }>,
  query: Ref<QueryValues>,
  replaceQuery: (values: QueryValues) => void,
) {
  const keys = computed(() => new Set<string>(definition()?.queryKeys))
  watch(keys, owned => {
    if (owned.has('page')) throw new Error('[loom][SURFACE_OPTION_INVALID] filters.queryKeys cannot include the reserved ListView query key "page".')
  }, { immediate: true, flush: 'sync' })
  const inline = computed(() => new Set<string>(definition()?.inlineKeys))
  const popoverKeys = computed(() => Object.keys(definition()?.fields ?? {}).filter(key => !inline.value.has(key)))
  const activeCount = computed(() => [...keys.value].filter(key => !inline.value.has(key) && query.value[key] !== undefined).length)
  const initial = definition()
  const draft = () => ({ ...definition()?.defaults, ...definition()?.toDraft(query.value) })
  const session = initial && useFormDraft({
    definition: () => definition() ?? initial,
    initial: () => [draft()],
    context: () => table.value.context ?? {} as C,
    disabled: () => false,
  })

  let revision = 0
  let pending: QueryValues | undefined
  function cancelValidation() {
    revision++
  }

  watch(query, values => {
    cancelValidation()
    const echo = pending && equalValue(values, pending)
    pending = undefined
    if (!echo) session?.replaceBaseline([draft()])
  }, { deep: true })

  watch(definition, filters => {
    cancelValidation()
    if (filters) session?.replaceBaseline([draft()], 'initialize')
  })

  async function apply(skipUnchanged = false) {
    if (!session || !definition()) return false
    const current = ++revision
    await nextTick()
    if (revision !== current) return false
    session.settle()
    const result = await session.validate()
    if (!result.success || revision !== current) return false

    const next = { ...query.value }
    for (const key of keys.value) delete next[key]
    for (const [key, value] of Object.entries(result.data)) {
      if (!keys.value.has(key)) throw new Error(`[loom][SURFACE_OPTION_INVALID] ListView filter output key "${key}" is not declared in filters.queryKeys.`)
      if (value !== undefined) next[key] = value
    }
    if (skipUnchanged && equalValue(next, query.value)) return true
    next.page = 1
    pending = coerceQueryValues(next, collectionDefaults(table.value.defaultPageSize))
    replaceQuery(next)
    return true
  }

  async function reset(popoverOnly = false) {
    if (!session) return
    if (popoverOnly && inline.value.size) {
      const defaults: Readonly<Record<string, unknown>> = definition()?.defaults ?? {}
      for (const key of popoverKeys.value) session.setValue(key, defaults[key])
    } else {
      session.reset()
      session.settle()
    }
    await apply()
  }

  if (session) {
    watch(session.editVersion, () => apply(), { flush: 'sync' })
    session.start()
  }

  function field<K extends Extract<keyof I, string>>(key: K): ListFilterField<I[K]> {
    const control = session?.fieldFor(key)
    const label = control?.label ?? key
    const props = control?.props ?? {}
    const placeholder = typeof props.placeholder === 'string' && props.placeholder ? props.placeholder : label
    const value = session?.controlValue(key) as I[K] | undefined
    const setValue = (next: I[K] | undefined) => session?.setValue(key, next)
    const error = session?.issueFor(key)
    return {
      key, label, value, setValue, error, props, touched: session?.touchedField(key) ?? false,
      input: { ...props, placeholder, 'aria-label': label, modelValue: value, 'onUpdate:modelValue': setValue, error },
      options: filterOptions(props.data),
    }
  }

  const empty = snapshotDraft<I>({})
  const slotProps = computed<FilterSlotProps<I, O>>(() => ({
    draft: session?.draft.value ?? empty,
    issues: session?.issues.value ?? [],
    validating: session?.validating.value ?? false,
    setValue: (key, value) => session?.setValue(key, value),
    validate: async () => session?.validate(),
    reset: () => reset(),
    setError: (key, message) => session?.setControlError(key, message),
    errorFor: key => session?.issueFor(key),
    touched: key => session?.touchedField(key) ?? false,
    touch: key => session?.touch(key),
    field,
  }))

  return { session, slotProps, popoverKeys, activeCount, cancelValidation, apply, reset }
}
