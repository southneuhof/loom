import { computed, nextTick, proxyRefs, watch, type Ref } from 'vue'
import type { CollectionLoadContext, CollectionMeta, CollectionResult, SubmitError } from '../../contracts'
import type { CollectionSlotProps, CollectionSourceOptions } from './contracts'
import type { QueryValues } from '../../query/contracts'
import { coerceQueryValues, useNamespacedQuery } from '../../query/namespace'
import { useLoader } from '../../query/loader'
import { collectionFilters, collectionKey } from '../../query/keys'
import { instanceIdentity } from './useCoreData'
import { sourceScope } from '../../resources/source'
import { useCollectionQuery } from '../../query/collectionRequest'

export interface UseCollectionOptions {
  onUpdateQuery?: (query: QueryValues) => void
}

export interface CollectionReader<TRecord extends object, TQuery extends object> {
  readonly records: Ref<TRecord[]>
  readonly meta: Ref<CollectionMeta | undefined>
  readonly context: Ref<unknown>
  readonly loading: Ref<boolean>
  readonly error: Ref<SubmitError | undefined>
  readonly empty: Ref<boolean>
  readonly query: Ref<TQuery>
  readonly refresh: () => Promise<void>
  readonly updateQuery: (patch: QueryValues) => void
  replaceQuery: (values: QueryValues) => void
  resetQuery: () => void
}

export const collectionDefaults = (pageSize = 10) => ({ page: 1, pageSize })

export function useCollection<TRecord extends object, TQuery extends object>(
  sourceGetter: () => CollectionSourceOptions<TRecord, TQuery>,
  options: UseCollectionOptions = {},
): CollectionReader<TRecord, TQuery> {
  const source = computed(sourceGetter)
  const defaults = computed(() => collectionDefaults(source.value.defaultPageSize))
  const controlled = () => source.value.query !== undefined
  const fallbackOwner = instanceIdentity('collection')
  const owner = computed(() => source.value.source?.key ?? source.value.resource ?? source.value.namespace ?? fallbackOwner)
  const searchParameters = computed(() => sourceScope(source.value.source, source.value.searchParameters))
  const namespace = () => source.value.namespace
  const queryState = useNamespacedQuery({ namespace: () => namespace() ?? 'collection', defaults })
  const queryValues = computed(() => controlled()
    ? coerceQueryValues(source.value.query as QueryValues, defaults.value)
    : queryState.values.value)
  let namespaceChange = false
  watch(() => namespace() ?? owner.value, () => {
    namespaceChange = true
    void nextTick().then(() => { namespaceChange = false })
  }, { flush: 'sync' })

  watch(queryState.values, (value) => {
    if (!controlled() && !namespaceChange) options.onUpdateQuery?.(value)
  }, { deep: true })

  const effectiveQuery = computed(() => source.value.reorderable ? collectionFilters(queryValues.value) : queryValues.value)
  const querySchema = () => source.value.source?.querySchema ?? source.value.querySchema
  const request = useCollectionQuery(effectiveQuery, querySchema, () => source.value.data === undefined)
  const load = computed(() => {
    const { source: read, load, sourceGuard } = source.value
    if (!read && !load) return undefined
    return async (context: CollectionLoadContext<TQuery>) => {
      sourceGuard?.beforeLoad(context)
      const result = await (read ? read.load(context) : load!(context))
      if (sourceGuard) result.data.forEach(record => sourceGuard.record(record))
      return result
    }
  })
  const context = computed(() => ({ query: request.query.value ?? effectiveQuery.value as TQuery, searchParameters: searchParameters.value }))
  const loaded = useLoader<CollectionLoadContext<TQuery>, CollectionResult<TRecord>>({
    key: computed(() => collectionKey({
      resource: owner.value, operation: source.value.source?.operation, namespace: source.value.source ? undefined : namespace(),
      searchParameters: searchParameters.value, query: request.query.value as QueryValues | undefined,
    })),
    context, load, enabled: () => request.query.value !== undefined,
    data: computed(() => source.value.data && { data: source.value.data, meta: source.value.meta }),
  })
  const loading = computed(() => request.pending.value || loaded.loading.value)
  const error = computed(() => request.error.value ?? loaded.error.value)
  const records = computed(() => {
    const records = loaded.data.value?.data ?? []
    const { data, sourceGuard } = source.value
    if (data !== undefined && sourceGuard) {
      sourceGuard.beforeLoad(context.value)
      records.forEach(record => sourceGuard.record(record))
    }
    return records
  })

  function publishQuery(values: QueryValues): void {
    if (controlled()) options.onUpdateQuery?.(values)
    else queryState.replace(values)
  }

  return {
    records,
    meta: computed(() => loaded.data.value?.meta),
    context: computed(() => loaded.data.value?.context),
    loading,
    error,
    empty: computed(() => !loading.value && !error.value && !records.value.length),
    query: queryValues as Ref<TQuery>,
    refresh: async () => { if (source.value.data === undefined && request.query.value !== undefined) await loaded.refresh() },
    updateQuery: patch => publishQuery({ ...queryValues.value, ...patch }),
    replaceQuery: values => publishQuery(coerceQueryValues(values, defaults.value)),
    resetQuery: () => publishQuery(defaults.value),
  }
}

export function collectionSlot<R extends object, Q extends object>(reader: CollectionReader<R, Q>): CollectionSlotProps<R, Q> {
  const { replaceQuery, resetQuery, ...slot } = proxyRefs(reader)
  return slot
}

export function collectionContent<R extends object, Q extends object, P extends CollectionSourceOptions<R, Q>>(
  props: P, { context: resultContext, ...state }: CollectionSlotProps<R, Q>,
) {
  const { data, load, source, sourceGuard, resource, searchParameters, ...presentation } = props
  return { ...presentation, ...state, resultContext, querySchema: source?.querySchema ?? presentation.querySchema }
}
