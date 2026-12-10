import { computed, toValue, unref, type MaybeRef, type MaybeRefOrGetter, type Ref } from 'vue'
import { CancelledError, useQuery } from '@tanstack/vue-query'
import { useFrameworkAdapters } from '../adapters/projectAdapters'
import type { Load, LoadSignalContext } from '../contracts/load'
import type { SubmitError } from '../contracts/results'
import { useFrameworkQueryClient } from './client'
import type { QueryKey } from './contracts'
import { readFailureFeedbackMetaKey } from './feedback'
import { isSameKey } from './keys'
import { usePageReadiness } from './readiness'

export interface LoaderOptions<TContext extends LoadSignalContext, TResult> {
  key: MaybeRefOrGetter<QueryKey>
  context: MaybeRefOrGetter<Omit<TContext, 'signal'>>
  load: MaybeRef<Load<TContext, TResult> | undefined>
  data?: MaybeRef<TResult | undefined>
  enabled?: MaybeRefOrGetter<boolean>
}
export interface LoaderState<TResult> {
  data: Ref<TResult | undefined>
  error: Ref<SubmitError | undefined>
  loading: Ref<boolean>
  refresh: () => Promise<void>
}

const missingResult = Symbol('loom-missing-result')

export function useLoader<TContext extends LoadSignalContext, TResult>(options: LoaderOptions<TContext, TResult>): LoaderState<TResult> {
  const { data: { normalizeError } } = useFrameworkAdapters()
  const client = useFrameworkQueryClient()
  const external = computed(() => unref(options.data))
  const loader = computed(() => unref(options.load))
  if (external.value !== undefined && loader.value) throw new Error('[loom] `data` and `load` are alternatives; supply only one.')

  const enabled = computed(() => external.value === undefined && !!loader.value && (toValue(options.enabled) ?? true))
  const queryKey = computed(() => toValue(options.key))
  const query = useQuery<TResult | typeof missingResult>({
    queryKey,
    enabled,
    meta: { [readFailureFeedbackMetaKey]: normalizeError },
    queryFn: async ({ signal }) => {
      if (!loader.value) throw new CancelledError()
      return await loader.value({ ...toValue(options.context), signal } as TContext) ?? missingResult
    },
  })
  const data = computed(() => external.value !== undefined ? external.value : query.data.value === missingResult ? undefined : query.data.value)
  const error = computed(() => enabled.value && query.error.value ? normalizeError(query.error.value) : undefined)
  const loading = computed(() => enabled.value && query.isPending.value)
  usePageReadiness()?.track(computed(() => enabled.value && (query.isPending.value || query.isFetching.value)), error)

  async function refresh() {
    const key = queryKey.value
    const active = client.getQueryCache().find({ queryKey: key, exact: true })
    const count = active?.state.dataUpdateCount
    await query.refetch({ throwOnError: true })
    if (!isSameKey(queryKey.value, key) || active && (active.state.dataUpdateCount === count || active.state.isInvalidated)) {
      throw new CancelledError()
    }
  }

  return { data, error, loading, refresh }
}
