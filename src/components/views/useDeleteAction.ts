import { computed, onBeforeUnmount, ref, shallowReactive, watch } from 'vue'
import { isCancelledError } from '@tanstack/vue-query'
import { toast } from 'vue-sonner'
import { normalizeWriteError, useFrameworkAdapters } from '../../adapters/projectAdapters'
import type { ListViewDeleteState } from './contracts'
import type { SubmitError } from '../../contracts'
import { WriteRefreshError } from '../../contracts/results'

type DeleteOutcome =
  | { kind: 'pending' }
  | { kind: 'error'; error: Readonly<SubmitError>; refreshing: boolean }

type DeleteResult =
  | { kind: 'deleted'; value: unknown }
  | { kind: 'failed'; error: Readonly<SubmitError> }
  | { kind: 'stale' }

export function useDeleteAction<TRecord extends object>(options: {
  view: 'list' | 'detail'
  scope: readonly (() => unknown)[]
  key: (record: TRecord) => string | undefined
  action: () => ((record: TRecord) => Promise<unknown>) | undefined
  readReady?: () => boolean
}) {
  const { data } = useFrameworkAdapters()
  const outcomes = shallowReactive(new Map<string, DeleteOutcome>())
  const openKey = ref<string>()
  const revision = ref(0)
  let mounted = true

  watch([...options.scope], () => {
    revision.value += 1
    if (options.view === 'detail') outcomes.clear()
    openKey.value = undefined
  }, { flush: 'sync' })
  onBeforeUnmount(() => { mounted = false })

  async function refresh(key: string, outcome: Extract<DeleteOutcome, { kind: 'error' }>, error: WriteRefreshError, runRevision: number) {
    if (!mounted || revision.value !== runRevision || outcome.refreshing || outcomes.get(key) !== outcome) return
    const recovering = { ...outcome, refreshing: true }
    outcomes.set(key, recovering)
    try {
      await error.refresh()
      if (!mounted || outcomes.get(key) !== recovering) return
      if (revision.value === runRevision) outcomes.delete(key)
      else outcomes.set(key, outcome)
    } catch (cause) {
      if (!mounted || outcomes.get(key) !== recovering) return
      const current = revision.value === runRevision
      if (current && isCancelledError(cause) && options.readReady?.()) {
        outcomes.delete(key)
        return
      }
      outcomes.set(key, outcome)
      if (current && !isCancelledError(cause)) toast.warning('Changes saved. Could not refresh the data.')
    }
  }

  function state(key: string | undefined): ListViewDeleteState {
    const outcome = key === undefined ? undefined : outcomes.get(key)
    if (key === undefined || outcome?.kind !== 'error') {
      const pending = outcome?.kind === 'pending'
      return { disabled: pending, pending }
    }

    const { error, refreshing } = outcome
    const runRevision = revision.value
    return {
      disabled: true,
      pending: false,
      error,
      ...(refreshing ? { refreshing: true } : {}),
      ...(error instanceof WriteRefreshError ? { refresh: () => refresh(key, outcome, error, runRevision) } : {}),
    }
  }

  async function execute(record: TRecord, key: string, action: (record: TRecord) => Promise<unknown>): Promise<DeleteResult> {
    const runRevision = revision.value
    const pending: DeleteOutcome = { kind: 'pending' }
    outcomes.set(key, pending)
    const ownsRun = () => mounted && outcomes.get(key) === pending
    const currentAction = () => revision.value === runRevision && (options.view === 'detail' || options.action() === action)
    let value: unknown
    try {
      value = await action(record)
    } catch (cause) {
      if (!ownsRun()) return { kind: 'stale' }
      const error = normalizeWriteError(cause, data.normalizeError)
      if (error.postWrite) outcomes.set(key, { kind: 'error', error: Object.freeze(error), refreshing: false })
      else outcomes.delete(key)
      return currentAction() ? { kind: 'failed', error } : { kind: 'stale' }
    }
    const ownsOutcome = ownsRun()
    if (ownsOutcome) outcomes.delete(key)
    return options.view === 'detail' || (ownsOutcome && currentAction()) ? { kind: 'deleted', value } : { kind: 'stale' }
  }

  async function run(record: TRecord): Promise<unknown> {
    const key = options.key(record)
    const action = options.action()
    if (key === undefined || !action) throw new Error(`${options.view === 'list' ? 'ListView' : 'DetailView'} has no delete action.`)
    const existing = outcomes.get(key)
    if (existing?.kind === 'error') throw existing.error
    if (existing) throw new Error('A delete request is already in progress.')
    const result = await execute(record, key, action)
    if (result.kind === 'failed') throw result.error
    if (result.kind === 'stale') throw new Error(`Delete completed after the ${options.view} changed.`)
    return result.value
  }

  function setOpen(key: string | undefined, open: boolean) {
    if (key === undefined) return
    if (open) openKey.value = key
    else if (openKey.value === key) openKey.value = undefined
  }

  async function confirm(record: TRecord, key: string | undefined): Promise<boolean> {
    const action = options.action()
    if (key === undefined || openKey.value !== key || !action || outcomes.has(key)) return false
    const runRevision = revision.value
    const result = await execute(record, key, action)
    if (!mounted || revision.value !== runRevision || result.kind === 'stale') return false
    if (result.kind === 'deleted') {
      setOpen(key, false)
      toast.success('Record deleted.')
      return true
    }
    if (result.error instanceof WriteRefreshError) {
      setOpen(key, false)
      toast.warning('Changes saved. Could not refresh the data.')
    } else if (!result.error.postWrite) toast.error(result.error.message)
    return false
  }

  return {
    state,
    run,
    confirm,
    setOpen,
    openKey: computed(() => openKey.value),
    revision: computed(() => revision.value),
  }
}
