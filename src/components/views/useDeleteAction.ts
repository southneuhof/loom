import { onBeforeUnmount, ref, shallowReactive, watch } from 'vue'
import { isCancelledError } from '@tanstack/vue-query'
import { toast } from 'vue-sonner'
import { normalizeWriteError, useFrameworkAdapters } from '../../adapters/projectAdapters'
import type { ListViewDeleteState } from './contracts'
import { WriteRefreshError, type SubmitError } from '../../contracts/results'

type Outcome = { error?: Readonly<SubmitError>; refreshing?: boolean }
const refreshWarning = 'Changes saved. Could not refresh the data.'

export function useDeleteAction<TRecord extends object>(options: {
  view: 'list' | 'detail'
  scope: readonly (() => unknown)[]
  key: (record: TRecord) => string | undefined
  action: () => ((record: TRecord) => Promise<unknown>) | undefined
  readReady?: () => boolean
}) {
  const { data } = useFrameworkAdapters()
  const outcomes = shallowReactive(new Map<string, Outcome>())
  const openKey = ref<string>()
  const revision = ref(0)
  const detail = options.view === 'detail'
  watch(options.scope, () => {
    revision.value++
    openKey.value = undefined
    if (detail) outcomes.clear()
  }, { flush: 'sync' })
  onBeforeUnmount(() => { revision.value++; outcomes.clear() })

  function state(key: string | undefined): ListViewDeleteState {
    const outcome = key === undefined ? undefined : outcomes.get(key)
    const error = outcome?.error
    const pending = !!outcome && !error
    if (key === undefined || !error) return { disabled: pending, pending }
    const version = revision.value
    const refresh = error instanceof WriteRefreshError ? async () => {
      if (version !== revision.value || outcome.refreshing || outcomes.get(key) !== outcome) return
      const running = { error, refreshing: true }
      outcomes.set(key, running)
      try {
        await error.refresh()
        if (outcomes.get(key) === running) {
          if (version === revision.value) outcomes.delete(key)
          else outcomes.set(key, outcome)
        }
      } catch (cause) {
        if (outcomes.get(key) !== running) return
        const canceled = isCancelledError(cause)
        if (version === revision.value && canceled && options.readReady?.()) outcomes.delete(key)
        else outcomes.set(key, outcome)
        if (version === revision.value && !canceled) toast.warning(refreshWarning)
      }
    } : undefined
    return { disabled: true, pending, error, refreshing: outcome.refreshing, refresh }
  }

  async function run(record: TRecord) {
    const key = options.key(record)
    const action = options.action()
    if (key === undefined || !action) throw new Error(`${detail ? 'DetailView' : 'ListView'} has no delete action.`)
    const existing = outcomes.get(key)
    if (existing) throw existing.error ?? new Error('A delete request is already in progress.')
    const version = revision.value
    const pending = {}
    const owns = () => outcomes.get(key) === pending
    const current = () => revision.value === version && (detail || options.action() === action)
    const stale = () => new Error(`Delete completed after the ${options.view} changed.`)
    outcomes.set(key, pending)
    try {
      let result: unknown
      try {
        result = await action(record)
      } catch (cause) {
        if (!owns()) throw stale()
        const error = normalizeWriteError(cause, data.normalizeError)
        if (error.postWrite) outcomes.set(key, { error: Object.freeze(error) })
        throw current() ? error : stale()
      }
      if (detail || (owns() && current())) return result
      throw stale()
    } finally {
      if (owns()) outcomes.delete(key)
    }
  }

  function setOpen(key: string | undefined, open: boolean) {
    if (key !== undefined && (open || openKey.value === key)) openKey.value = open ? key : undefined
  }

  async function confirm(record: TRecord, key: string | undefined) {
    const action = options.action()
    if (key === undefined || openKey.value !== key || !action || outcomes.has(key)) return false
    const version = revision.value
    const current = () => version === revision.value && (detail || options.action() === action)
    try {
      await run(record)
    } catch (cause) {
      if (!current()) return false
      const error = cause as SubmitError
      if (error instanceof WriteRefreshError) {
        setOpen(key, false)
        toast.warning(refreshWarning)
      } else if (!error.postWrite) toast.error(error.message)
      return false
    }
    if (!current()) return false
    setOpen(key, false)
    toast.success('Record deleted.')
    return true
  }

  return { state, run, confirm, setOpen, openKey, revision }
}
