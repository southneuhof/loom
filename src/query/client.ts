import { CancelledError, isCancelledError, QueryClient, useQueryClient, type InvalidateQueryFilters, type Query } from '@tanstack/vue-query'
import type { QueryRuntimeDefaults } from '../adapters/projectAdapters'
import type { RecordIdentity } from '../contracts/load'
import { withWriteRefreshFeedbackSuppressed } from './feedback'
import { collectionKeyPrefix, recordKeyPrefix, resourceKey, resourceOptionsKeyPrefix } from './keys'

export { useQueryClient as useFrameworkQueryClient }

export function createFrameworkQueryClient(defaults: QueryRuntimeDefaults = {}): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false, ...defaults } } })
}

export interface ResourceInvalidation {
  resource: string
  id?: RecordIdentity
  outcome?: 'refresh' | 'removed'
}

export async function invalidateResourceData(client: QueryClient, { resource, id, outcome }: ResourceInvalidation, suppressFeedback = false): Promise<void> {
  const collections = id === undefined ? [resourceKey(resource)] : [collectionKeyPrefix(resource), resourceOptionsKeyPrefix(resource)]
  const filters: InvalidateQueryFilters[] = collections.map(queryKey => ({ queryKey, refetchType: 'active' }))
  if (id !== undefined) filters.push({ queryKey: recordKeyPrefix(resource, id), refetchType: outcome === 'removed' ? 'none' : 'active' })

  const active = new Map<Query, number>()
  const targets = filters.flatMap(filter => {
    const queries = client.getQueryCache().findAll(filter)
    if (!queries.length) return [filter]
    return queries.map(query => {
      if (filter.refetchType !== 'none' && query.isActive() && !query.isStatic()) active.set(query, query.state.dataUpdateCount)
      return { ...filter, queryKey: query.queryKey, exact: true }
    })
  })
  const refresh = () => Promise.allSettled(targets.map(filter => client.invalidateQueries(filter, { throwOnError: true })))
  const results = await (suppressFeedback ? withWriteRefreshFeedbackSuppressed(client, [...active.keys()], refresh) : refresh())
  const failures = results.filter(result => result.status === 'rejected')
  const failure = failures.find(result => !isCancelledError(result.reason))
  if (failure) throw failure.reason
  if (failures.length || [...active].some(([query, count]) => query.state.dataUpdateCount === count)) throw new CancelledError()
}
