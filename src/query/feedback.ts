import type { App } from 'vue'
import { isCancelledError, type Query, type QueryCache, type QueryClient } from '@tanstack/vue-query'
import { toast } from 'vue-sonner'
import type { SubmitError } from '../contracts/results'

export const readFailureFeedbackMetaKey = 'loomReadFailureFeedback'

export interface ReadFailureFeedbackMeta {
  normalizeError: (error: unknown) => SubmitError
}

interface FeedbackOwner {
  appCount: number
  unsubscribe?: () => void
  suppressedQueries: Map<Query, number>
}

const feedbackKey = Symbol()
type FeedbackCache = QueryCache & { [feedbackKey]?: FeedbackOwner }

function ownerFor(client: QueryClient): FeedbackOwner {
  const cache: FeedbackCache = client.getQueryCache()
  return cache[feedbackKey] ??= { appCount: 0, suppressedQueries: new Map() }
}

function readFeedbackMeta(value: unknown): ReadFailureFeedbackMeta | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const normalizeError = Reflect.get(value, 'normalizeError')
  return typeof normalizeError === 'function' ? { normalizeError } : undefined
}

function startOwner(client: QueryClient, owner: FeedbackOwner): void {
  if (owner.unsubscribe) return
  owner.unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'error') return
    if (isCancelledError(event.action.error) || !event.query.isActive() || event.query.isStatic()) return
    if (owner.suppressedQueries.has(event.query)) return
    const meta = readFeedbackMeta(event.query.meta?.[readFailureFeedbackMetaKey])
    if (!meta) return
    toast.error(meta.normalizeError(event.action.error).message)
  })
}

export function installReadFailureFeedback(app: App, client: QueryClient): void {
  const owner = ownerFor(client)
  owner.appCount += 1
  startOwner(client, owner)
  let active = true
  app.onUnmount(() => {
    if (!active) return
    active = false
    owner.appCount -= 1
    if (owner.appCount !== 0) return
    owner.unsubscribe?.()
    owner.unsubscribe = undefined
  })
}

export async function withWriteRefreshFeedbackSuppressed<TResult>(
  client: QueryClient,
  queries: readonly Query[],
  operation: () => Promise<TResult>,
): Promise<TResult> {
  const owner = ownerFor(client)
  for (const query of queries) owner.suppressedQueries.set(query, (owner.suppressedQueries.get(query) ?? 0) + 1)
  try {
    return await operation()
  } finally {
    for (const query of queries) {
      const count = owner.suppressedQueries.get(query) ?? 0
      if (count <= 1) owner.suppressedQueries.delete(query)
      else owner.suppressedQueries.set(query, count - 1)
    }
  }
}
