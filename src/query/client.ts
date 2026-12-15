import { CancelledError, isCancelledError, QueryClient, useQueryClient, type Query } from '@tanstack/vue-query'
import type { QueryRuntimeDefaults } from '../adapters/projectAdapters'
import type { RecordIdentity } from '../contracts/load'
import { withWriteRefreshFeedbackSuppressed } from './feedback'
import { collectionKeyPrefix, recordKeyPrefix, resourceKey, resourceOptionsKeyPrefix } from './keys'

export { useQueryClient as useFrameworkQueryClient }
export const missingReadResult = Symbol('loom-missing-result')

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
  related?: readonly string[]
}

export async function invalidateResourceData(client: QueryClient, { resource, id, outcome, related }: ResourceInvalidation, suppressFeedback = false): Promise<void> {
  const prefixes = id === undefined ? [resourceKey(resource)] : [collectionKeyPrefix(resource), resourceOptionsKeyPrefix(resource)]
  if (id !== undefined) {
    const queryKey = recordKeyPrefix(resource, id)
    if (outcome === 'removed') {
      await client.cancelQueries({ queryKey })
      client.setQueriesData({ queryKey }, missingReadResult)
      client.removeQueries({ queryKey })
    } else prefixes.push(queryKey)
  }

  for (const key of new Set(related)) if (key !== resource) prefixes.push(resourceKey(key))
  const cache = client.getQueryCache()
  const targets = prefixes.flatMap(queryKey => cache.findAll({ queryKey }))
  const active = new Map<Query, number>()
  for (const query of targets) {
    if (query.isActive() && !query.isStatic()) active.set(query, query.state.dataUpdateCount)
  }
  const refresh = () => Promise.allSettled(targets.map(({ queryKey }) =>
    client.invalidateQueries({ queryKey, exact: true }, { throwOnError: true }),
  ))
  const results = await (suppressFeedback ? withWriteRefreshFeedbackSuppressed(client, [...active.keys()], refresh) : refresh())
  const failures = results.filter(result => result.status === 'rejected')
  const failure = failures.find(result => !isCancelledError(result.reason))
  if (failure) throw failure.reason
  if (failures.length || [...active].some(([query, count]) => query.state.dataUpdateCount === count)) throw new CancelledError()
}
