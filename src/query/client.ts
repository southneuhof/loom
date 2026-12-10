import { CancelledError, isCancelledError, QueryClient, useQueryClient, type InvalidateQueryFilters, type Query } from '@tanstack/vue-query'
import type { QueryRuntimeDefaults } from '../adapters/projectAdapters'
import type { RecordIdentity } from '../contracts/load'
import { withWriteRefreshFeedbackSuppressed } from './feedback'
import type { QueryKey } from './contracts'
import { collectionKeyPrefix, isSameKey, recordKeyPrefix, resourceKey, resourceOptionsKeyPrefix } from './keys'

export { useQueryClient as useFrameworkQueryClient }

export function createFrameworkQueryClient({ retry = 1, ...defaults }: QueryRuntimeDefaults = {}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        ...defaults,
        retry(failureCount, error) {
          if (failureCount >= retry) return false
          if (error && typeof error === 'object' && 'status' in error && typeof error.status === 'number') {
            return error.status >= 500 && error.status < 600
          }
          const cause: unknown = error instanceof Error ? error.cause ?? error : error
          return cause instanceof TypeError || cause instanceof Error && cause.name === 'NetworkError'
        },
      },
    },
  })
}

export interface ResourceInvalidation {
  resource: string
  id?: RecordIdentity
  outcome?: 'refresh' | 'removed'
  deferRefresh?: QueryKey
}

export async function invalidateResourceData(client: QueryClient, { resource, id, outcome, deferRefresh }: ResourceInvalidation, suppressFeedback = false): Promise<void> {
  const collections = id === undefined ? [resourceKey(resource)] : [collectionKeyPrefix(resource), resourceOptionsKeyPrefix(resource)]
  const filters: InvalidateQueryFilters[] = collections.map(queryKey => ({ queryKey, refetchType: 'active' }))
  if (id !== undefined) filters.push({ queryKey: recordKeyPrefix(resource, id), refetchType: outcome === 'removed' ? 'none' : 'active' })

  const active = new Map<Query, number>()
  const targets = filters.flatMap(filter => {
    const queries = client.getQueryCache().findAll(filter)
    if (!queries.length) return [filter]
    return queries.map(query => {
      const refetchType = deferRefresh && isSameKey(query.queryKey, deferRefresh) ? 'none' : filter.refetchType
      if (refetchType !== 'none' && query.isActive() && !query.isStatic()) active.set(query, query.state.dataUpdateCount)
      return { queryKey: query.queryKey, exact: true, refetchType }
    })
  })
  const refresh = () => Promise.allSettled(targets.map(filter => client.invalidateQueries(filter, { throwOnError: true })))
  const results = await (suppressFeedback ? withWriteRefreshFeedbackSuppressed(client, [...active.keys()], refresh) : refresh())
  const failures = results.filter(result => result.status === 'rejected')
  const failure = failures.find(result => !isCancelledError(result.reason))
  if (failure) throw failure.reason
  if (failures.length || [...active].some(([query, count]) => query.state.dataUpdateCount === count)) throw new CancelledError()
}
