import { inject, onScopeDispose, watch, type InjectionKey, type Ref } from 'vue'

type PageReadinessState = 'loading' | 'ready' | 'error'

type TrackedLoader = {
  generation: number
  loading: Readonly<Ref<boolean>>
  error: Readonly<Ref<unknown>>
}

function errorText(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message
  return undefined
}

export function createPageReadiness(element: HTMLElement) {
  const loaders = new Set<TrackedLoader>()
  let generation = 0
  let navigationSettled = false
  let evaluation = 0

  function writeState(state: PageReadinessState, error?: unknown) {
    element.dataset.pageState = state
    const message = errorText(error)
    if (message) element.dataset.pageError = message
    else delete element.dataset.pageError
  }

  function pendingState() {
    const current = [...loaders].filter((loader) => loader.generation === generation)
    const error = current.find((loader) => loader.error.value)?.error.value
    if (error) {
      writeState('error', error)
      return true
    }
    if (current.some((loader) => loader.loading.value)) {
      writeState('loading')
      return true
    }
    return false
  }

  function scheduleEvaluation() {
    const currentEvaluation = ++evaluation
    const isCurrent = () => currentEvaluation === evaluation && navigationSettled
    queueMicrotask(() => {
      if (!isCurrent() || pendingState()) return
      const view = element.ownerDocument.defaultView
      const publish = () => {
        if (isCurrent() && !pendingState()) writeState('ready')
      }
      if (view?.requestAnimationFrame) view.requestAnimationFrame(() => view.requestAnimationFrame(publish))
      else setTimeout(publish, 0)
    })
  }

  return {
    begin() {
      generation += 1
      navigationSettled = false
      evaluation += 1
      writeState('loading')
    },
    settle() {
      navigationSettled = true
      scheduleEvaluation()
    },
    fail(error?: unknown) {
      evaluation += 1
      navigationSettled = true
      writeState('error', error)
    },
    track(loading: Readonly<Ref<boolean>>, error: Readonly<Ref<unknown>>) {
      const loader = { generation, loading, error }
      loaders.add(loader)
      const stop = watch([loading, error], ([pending, failure]) => {
        if (pending || failure) loader.generation = generation
        scheduleEvaluation()
      }, { immediate: true, flush: 'sync' })
      onScopeDispose(() => {
        stop()
        loaders.delete(loader)
        scheduleEvaluation()
      })
    },
  }
}

export const pageReadinessKey: InjectionKey<ReturnType<typeof createPageReadiness>> = Symbol()

export function usePageReadiness() {
  return inject(pageReadinessKey, undefined)
}
