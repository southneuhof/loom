import { computed, nextTick, watch, type Ref } from 'vue'
import type { CollectionLoadContext, CollectionMeta, CollectionResult, SubmitError } from '../../contracts'
import type { CollectionSourceOptions } from './contracts'
import type { QueryValues } from '../../query/contracts'
import { coerceQueryValues, useLoader, useNamespacedQuery } from '../../query'
import { collectionKey } from '../../query/keys'
import { instanceIdentity } from './useCoreData'
import { resourceLoaderOwner, resourceLoaderParameters } from '../../resources/sourceMetadata'
import { createSchemaRuntime } from '../../schemas/schemaRuntime'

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

function queryError(issues: readonly { path: readonly (string | number)[] }[]): Error {
  return new Error(`[loom][SURFACE_OPTION_INVALID] Collection query does not match querySchema at "${issues[0]?.path.join('.') || '$'}".`)
}

export function useCollection<TRecord extends object, TQuery extends object>(
  sourceGetter: () => CollectionSourceOptions<TRecord, TQuery>,
  options: UseCollectionOptions = {},
): CollectionReader<TRecord, TQuery> {
  const source = computed(sourceGetter)
  const defaults = computed<QueryValues>(() => ({ page: 1, limit: source.value.defaultPageSize ?? 10 }))
  const controlled = () => source.value.query !== undefined
  const fallbackOwner = instanceIdentity('collection')
  const owner = computed(() => resourceLoaderOwner(source.value.load, source.value.resource, source.value.namespace ?? fallbackOwner))
  const searchParameters = computed(() => resourceLoaderParameters(source.value.load, source.value.searchParameters))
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

  const effectiveQuery = computed<QueryValues>(() => {
    const values = queryValues.value
    if (!source.value.reorderable) return values
    const { page: _page, limit: _limit, sort_by: _sortBy, sort: _sort, ...filters } = values
    return filters
  })
  const load = computed(() => {
    const { load, querySchema, sourceGuard } = source.value
    if (!load) return undefined
    const runtime = querySchema && createSchemaRuntime(querySchema)
    return async (context: CollectionLoadContext<TQuery>) => {
      if (runtime) {
        const parsed = await runtime.parseAsync(context.query)
        if (!parsed.success) throw queryError(parsed.issues)
        const { page, limit } = context.query as QueryValues
        context = { ...context, query: { ...(page !== undefined && { page }), ...(limit !== undefined && { limit }), ...parsed.data } as TQuery }
      }
      sourceGuard?.beforeLoad(context)
      const result = await load(context)
      for (const record of result.data) sourceGuard?.record(record)
      return result
    }
  })
  const context = computed(() => ({ query: effectiveQuery.value as TQuery, searchParameters: searchParameters.value }))
  const loaded = useLoader<CollectionLoadContext<TQuery>, CollectionResult<TRecord>>({
    key: computed(() => collectionKey({ resource: owner.value, namespace: namespace(), ...context.value, query: effectiveQuery.value })),
    context, load,
    data: computed(() => source.value.data && { data: source.value.data, meta: source.value.meta }),
  })
  const records = computed(() => {
    const records = loaded.data.value?.data ?? []
    if (source.value.data !== undefined) {
      source.value.sourceGuard?.beforeLoad(context.value)
      for (const record of records) source.value.sourceGuard?.record(record)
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
    loading: loaded.loading,
    error: loaded.error,
    empty: computed(() => !loaded.loading.value && !loaded.error.value && !records.value.length),
    query: queryValues as Ref<TQuery>,
    refresh: loaded.refresh,
    updateQuery: patch => publishQuery({ ...queryValues.value, ...patch }),
    replaceQuery: values => publishQuery(coerceQueryValues(values, defaults.value)),
    resetQuery: () => publishQuery(defaults.value),
  }
}

export function collectionContent<TRecord extends object, TQuery extends object, TProps extends CollectionSourceOptions<TRecord, TQuery>>(
  props: TProps, reader: CollectionReader<TRecord, TQuery>,
) {
  const { data, load, sourceGuard, resource, searchParameters, ...presentation } = props
  return {
    ...presentation, records: reader.records.value, resultContext: reader.context.value, meta: reader.meta.value,
    loading: reader.loading.value, error: reader.error.value, empty: reader.empty.value, query: reader.query.value,
    refresh: reader.refresh, updateQuery: reader.updateQuery,
  }
}
