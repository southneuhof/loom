import { inject, type InjectionKey } from 'vue'
import { CancelledError, isCancelledError, QueryClient, useQueryClient } from '@tanstack/vue-query'
import type { QueryRuntimeDefaults } from '../adapters/projectAdapters'
import { withWriteRefreshFeedbackSuppressed } from './feedback'
import { collectionKeyPrefix, isSameKey, recordKeyPrefix, resourceKey, resourceOptionsKeyPrefix } from './keys'
import type { RecordIdentity } from '../contracts/load'
import type { QueryKey } from '../contracts/query'

export const frameworkQueryClientKey: InjectionKey<QueryClient> = Symbol.for('loom-query-client')

export const defaultQueryRuntimeDefaults: Required<QueryRuntimeDefaults> = {
  staleTime: 30_000,
  retry: 1,
  refetchOnWindowFocus: false,
}

export function createFrameworkQueryClient(defaults: QueryRuntimeDefaults = {}): QueryClient {
  const resolved = { ...defaultQueryRuntimeDefaults, ...defaults }
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: resolved.staleTime,
        retry: resolved.retry,
        refetchOnWindowFocus: resolved.refetchOnWindowFocus,
      },
    },
  })
}

export function useFrameworkQueryClient(): QueryClient {
  const client = inject(frameworkQueryClientKey, null)
  if (client) return client
  return useQueryClient()
}

export interface ResourceInvalidation {
  resource: string
  id?: RecordIdentity
  outcome?: 'refresh' | 'removed'
}

function selectResourceQueries(client: QueryClient, resource: string, id?: RecordIdentity) {
  const prefixes = id === undefined
    ? [resourceKey(resource)]
    : [collectionKeyPrefix(resource), resourceOptionsKeyPrefix(resource), recordKeyPrefix(resource, id)]
  const cache = client.getQueryCache()
  const groups = prefixes.map((key) => ({ key, queries: cache.findAll({ queryKey: key }) }))
  return groups
}

export async function invalidateResourceData(client: QueryClient, { resource, id, outcome = 'refresh' }: ResourceInvalidation, suppressFeedback = false): Promise<void> {
  const groups = selectResourceQueries(client, resource, id)
  const retiredPrefix = outcome === 'removed' && id !== undefined ? recordKeyPrefix(resource, id) : undefined
  const retires = (key: QueryKey): boolean => retiredPrefix !== undefined && isSameKey(key, retiredPrefix)
  const activeQueries = new Map(groups.filter(({ key }) => !retires(key)).flatMap(({ queries }) => queries)
    .filter((query) => query.isActive() && !query.isStatic())
    .map((query) => [query, query.state.dataUpdateCount]))
  const invalidate = () => Promise.allSettled(groups.flatMap((group) => {
    const refetchType = retires(group.key) ? 'none' as const : 'active' as const
    return group.queries.length > 0
      ? group.queries.map((query) => client.invalidateQueries({ queryKey: query.queryKey, exact: true, refetchType }, { throwOnError: true }))
      : [client.invalidateQueries({ queryKey: group.key, refetchType }, { throwOnError: true })]
  }))
  const results = await (suppressFeedback ? withWriteRefreshFeedbackSuppressed(client, [...activeQueries.keys()], invalidate) : invalidate())
  const errors = results.flatMap((result) => result.status === 'rejected' ? [result.reason] : [])
  const failedRead = errors.findIndex((error) => !isCancelledError(error))
  if (failedRead >= 0) throw errors[failedRead]
  const canceledRead = errors.some(isCancelledError)
    || [...activeQueries].some(([query, dataUpdateCount]) => query.state.dataUpdateCount === dataUpdateCount)
  if (canceledRead) throw new CancelledError()
}
