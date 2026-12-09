import { onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import type { QueryNamespace, QueryValues } from '../contracts/query'
import { useFrameworkAdapters } from '../adapters/projectAdapters'

function coerceValue(raw: unknown, fallback: unknown): unknown {
  if (raw === undefined || raw === null || raw === '') return fallback
  if (typeof fallback === 'number') {
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? parsed : fallback
  }
  if (typeof fallback === 'boolean') {
    if (raw === true || raw === 'true') return true
    if (raw === false || raw === 'false') return false
    return fallback
  }
  if (Array.isArray(fallback)) return Array.isArray(raw) ? raw : [raw]
  return raw
}

/** Applies defaults and repairs malformed URL values without throwing. */
export function coerceQueryValues(raw: QueryValues, defaults: QueryValues): QueryValues {
  const result: QueryValues = { ...defaults }
  for (const [key, value] of Object.entries(raw)) {
    result[key] = coerceValue(value, defaults[key])
  }
  return result
}

function serialize(values: QueryValues): string {
  return JSON.stringify(
    Object.keys(values)
      .sort()
      .map((key) => [key, values[key]]),
  )
}

export interface NamespacedQueryOptions {
  namespace: MaybeRefOrGetter<QueryNamespace>
  defaults?: MaybeRefOrGetter<QueryValues>
}

export interface NamespacedQuery {
  values: Ref<QueryValues>
  update: (patch: QueryValues) => void
  /** Sets the whole query, discarding keys absent from `values`. */
  replace: (values: QueryValues) => void
  reset: () => void
}

export function useNamespacedQuery(options: NamespacedQueryOptions): NamespacedQuery {
  const adapters = useFrameworkAdapters()
  const readDefaults = () => ({ ...(toValue(options.defaults) ?? {}) })

  const values = ref<QueryValues>(coerceQueryValues(adapters.query.read(toValue(options.namespace)), readDefaults()))
  let applied = serialize(values.value)

  const pull = (incoming: QueryValues) => {
    const next = coerceQueryValues(incoming, readDefaults())
    const serialized = serialize(next)
    if (serialized === applied) return
    applied = serialized
    values.value = next
  }

  const push = (next: QueryValues) => {
    const serialized = serialize(next)
    if (serialized === applied) return
    applied = serialized
    adapters.query.write(toValue(options.namespace), next)
  }

  let unwatchLocation = adapters.query.watch(toValue(options.namespace), pull)

  const stopNamespaceWatch = watch(
    () => toValue(options.namespace),
    (namespace) => {
      unwatchLocation()
      unwatchLocation = adapters.query.watch(namespace, pull)
      applied = ''
      pull(adapters.query.read(namespace))
    },
  )

  onScopeDispose(() => {
    unwatchLocation()
    stopNamespaceWatch()
  })

  return {
    values,
    update: (patch) => {
      const next = { ...values.value, ...patch }
      values.value = next
      push(next)
    },
    replace: (next) => {
      const coerced = coerceQueryValues(next, readDefaults())
      values.value = coerced
      push(coerced)
    },
    reset: () => {
      const next = readDefaults()
      values.value = next
      push(next)
    },
  }
}
