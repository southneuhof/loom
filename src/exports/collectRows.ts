import { stableValue } from '../query/keys'
import { createSchemaRuntime } from '../schemas/schemaRuntime'
import type { CollectionResult, RecordIdentity } from '../contracts'
import type { CollectionSourceOptions } from '../components/core/contracts'

export interface ExportCollection<TRecord extends object, TQuery extends object>
  extends Pick<CollectionSourceOptions<TRecord, TQuery>, 'load' | 'sourceGuard' | 'querySchema' | 'searchParameters'> {
  data?: readonly TRecord[]
  firstPage?: CollectionResult<TRecord>
  query: TQuery
  signal?: AbortSignal
  pageSize?: number
  recordIdentity?: (record: TRecord) => RecordIdentity | bigint
  identityKey?: string
}

function fingerprint(value: unknown): string {
  return JSON.stringify(stableValue(value), (_, item: unknown) =>
    typeof item === 'bigint' || typeof item === 'string' ? `${typeof item}:${item}` : item)

}

export async function collectExportRows<TRecord extends object, TQuery extends object>(source: ExportCollection<TRecord, TQuery>): Promise<TRecord[]> {
  const { data, load, signal, sourceGuard, recordIdentity, identityKey, searchParameters = {} } = source
  signal?.throwIfAborted()
  if (data) {
    sourceGuard?.beforeLoad({ query: source.query, searchParameters, signal })
    for (const record of data) sourceGuard?.record(record)
    return [...data]
  }
  if (!load) throw new Error('[loom] Export has no collection source.')
  const limit = source.pageSize ?? 200
  const query = { ...source.query, limit }
  const { firstPage } = source
  const complete = firstPage && (firstPage.meta?.page ?? 1) === 1
    && firstPage.meta?.total !== undefined && firstPage.data.length >= firstPage.meta.total ? firstPage : undefined
  const rows: TRecord[] = []
  const runtime = source.querySchema && createSchemaRuntime(source.querySchema)
  const identify = recordIdentity ?? (identityKey === undefined ? undefined : (record: TRecord) => Reflect.get(record, identityKey))
  const seen = new Set<string>()
  function identity(record: TRecord): string {
    const value: unknown = identify?.(record)
    if (recordIdentity || typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') return fingerprint(value)
    throw new Error('[loom] Export record has an invalid identity.')
  }
  for (let page = 1; page <= 10_000; page++) {
    signal?.throwIfAborted()
    let pageQuery: TQuery = { ...query, page }
    if (runtime) {
      const parsed = await runtime.parseAsync(pageQuery)
      signal?.throwIfAborted()
      if (!parsed.success) throw new Error('[loom] Export query does not match querySchema.')
      pageQuery = { page, limit, ...parsed.data } as TQuery
    }
    const context = { query: pageQuery, searchParameters, signal }
    sourceGuard?.beforeLoad(context)
    const { data: batch, meta } = (page === 1 && complete) || await load(context)
    signal?.throwIfAborted()
    for (const record of batch) sourceGuard?.record(record)
    const { total, totalPage, page: reportedPage } = meta ?? {}
    if (batch.length) {
      if (reportedPage !== undefined && reportedPage !== page) throw new Error('[loom] Export loader returned an unexpected page.')
      const keys = identify ? [...new Set(batch.map(identity))] : [JSON.stringify(batch.map(fingerprint).sort())]
      const overlaps = keys.filter(key => seen.has(key)).length
      if (overlaps) throw new Error(overlaps === keys.length
        ? '[loom] Export loader repeated a page.' : '[loom] Export loader returned records from an earlier page.')
      for (const key of keys) seen.add(key)
      rows.push(...batch)
    }
    if ((!batch.length && totalPage !== undefined && page < totalPage)
      || ((!batch.length || (totalPage !== undefined && page >= totalPage)) && total !== undefined && rows.length < total)) {
      throw new Error('[loom] Export collection is incomplete.')
    }
    if (!batch.length || (totalPage !== undefined && page >= totalPage)
      || (total !== undefined && rows.length >= total)
      || (totalPage === undefined && total === undefined && batch.length < limit)) return rows
  }
  throw new Error('[loom] Export stopped at the page safety limit.')
}
