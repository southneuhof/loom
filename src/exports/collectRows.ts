import type { RawSchema } from '../schemas/contracts'
import { stableValue } from '../query/keys'
import { createSchemaRuntime } from '../schemas/schemaRuntime'
import type { SourceGuard } from '../resources/sourceGuard'
import type { CollectionLoadContext, CollectionResult, MaybePromise, RecordIdentity } from '../contracts'

export interface ExportCollection<TRecord extends object, TQuery extends object> {
  sourceGuard?: SourceGuard<TRecord, CollectionLoadContext<TQuery>>
  data?: readonly TRecord[]
  load?: (context: CollectionLoadContext<TQuery>) => MaybePromise<CollectionResult<TRecord>>
  query: TQuery
  searchParameters?: Record<string, unknown>
  signal?: AbortSignal
  pageSize?: number
  querySchema?: RawSchema<object, TQuery>
  recordIdentity?: (record: TRecord) => RecordIdentity | bigint
  identityKey?: string
}

function fingerprint(value: unknown): string {
  return JSON.stringify(stableValue(value), (_key, item: unknown) => {
    if (typeof item === 'bigint') return `bigint:${item}`
    if (typeof item === 'string') return `string:${item}`
    return item
  })
}

export async function collectExportRows<TRecord extends object, TQuery extends object>(source: ExportCollection<TRecord, TQuery>): Promise<TRecord[]> {
  source.signal?.throwIfAborted()
  if (source.data !== undefined) {
    source.sourceGuard?.beforeLoad({ query: source.query, searchParameters: source.searchParameters ?? {}, signal: source.signal })
    for (const record of source.data) source.sourceGuard?.record(record)
    return [...source.data]
  }
  if (!source.load) throw new Error('[loom] Export has no collection source.')
  const query = Object.fromEntries(Object.entries(source.query))
  delete query.page
  delete query.limit
  const currentLimit: unknown = Reflect.get(source.query, 'limit')
  if (source.pageSize !== undefined && (!Number.isInteger(source.pageSize) || source.pageSize <= 0)) throw new Error('[loom] Export pageSize must be a positive integer.')
  const limit = source.pageSize ?? (typeof currentLimit === 'number' && Number.isInteger(currentLimit) && currentLimit > 0 ? currentLimit : 500)
  const rows: TRecord[] = []
  const runtime = source.querySchema && createSchemaRuntime(source.querySchema)
  const { recordIdentity, identityKey } = source
  const identify = recordIdentity ?? (identityKey === undefined ? undefined : (record: TRecord) => Reflect.get(record, identityKey))
  const seen = new Set<string>()
  function identity(record: TRecord): string {
    const value: unknown = identify?.(record)
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint'
      || (recordIdentity && value !== null && typeof value === 'object')) return fingerprint(value)
    throw new Error('[loom] Export record has an invalid identity.')
  }
  for (let page = 1; page <= 10_000; page++) {
    source.signal?.throwIfAborted()
    let pageQuery = { ...query, page, limit } as TQuery
    if (runtime) {
      const parsed = await runtime.parseAsync(pageQuery)
      source.signal?.throwIfAborted()
      if (!parsed.success) throw new Error('[loom] Export query does not match querySchema.')
      pageQuery = { page, limit, ...parsed.data } as TQuery
    }
    const context = { query: pageQuery, searchParameters: source.searchParameters ?? {}, signal: source.signal }
    source.sourceGuard?.beforeLoad(context)
    const result = await source.load(context)
    source.signal?.throwIfAborted()
    const batch = result.data
    for (const record of batch) source.sourceGuard?.record(record)
    if (!batch.length) {
      if ((result.meta?.total !== undefined && rows.length < result.meta.total) || (result.meta?.totalPage !== undefined && page < result.meta.totalPage)) throw new Error('[loom] Export collection is incomplete.')
      return rows
    }
    if (result.meta?.page !== undefined && result.meta.page !== page) throw new Error('[loom] Export loader returned an unexpected page.')
    const keys = identify ? [...new Set(batch.map(identity))] : [JSON.stringify(batch.map(fingerprint).sort())]
    if (keys.every((key) => seen.has(key))) throw new Error('[loom] Export loader repeated a page.')
    for (const key of keys) {
      if (seen.has(key)) throw new Error('[loom] Export loader returned records from an earlier page.')
      seen.add(key)
    }
    rows.push(...batch)
    if (result.meta?.totalPage !== undefined && page >= result.meta.totalPage) {
      if (result.meta.total !== undefined && rows.length < result.meta.total) throw new Error('[loom] Export collection is incomplete.')
      return rows
    }
    if (result.meta?.total !== undefined && rows.length >= result.meta.total) return rows
    if (result.meta?.totalPage === undefined && result.meta?.total === undefined && batch.length < limit) return rows
  }
  throw new Error('[loom] Export stopped at the page safety limit.')
}
