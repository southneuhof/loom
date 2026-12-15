import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { toast } from 'vue-sonner'
import type { CollectionSlotProps } from '../../core/contracts'
import type { ListViewSlotActions } from '../contracts'
import { defineResource } from '../../../resources/defineResource'
import ListView from '../ListView.vue'
import { flush, mountCore } from '../../core/__tests__/harness'

const first = { tenant: 'north', id: '1', name: 'First', reversed: false }
const second = { ...first, id: '2', name: 'Second' }
type Row = typeof first
const identity = ({ tenant, id, reversed }: Row) => reversed ? { id, tenant } : { tenant, id }
const confirmed = { disabled: true, error: { writeOutcome: 'confirmed' } }
const ready = { disabled: false, pending: false }
const list = { data: [first] }

async function mountDelete(standalone?: (row: Row) => Promise<unknown>, dialog = false) {
  const load = vi.fn(async () => list)
  const run = vi.fn(standalone ?? (async () => undefined))
  const props = (key: string) => standalone ? {
    table: { resource: key, columns: { name: {} }, load }, can: () => true, deleteRecord: run, recordIdentity: identity,
  } : {
    resource: defineResource({
      key, identity,
      list: { permission: null, columns: { name: {} }, load },
      delete: { permission: null, run },
    }),
  }
  let actions: ListViewSlotActions<Row>
  const collection = (slot: CollectionSlotProps<Row> & { actions: ListViewSlotActions<Row> }) => {
    actions = slot.actions
    return h('div', slot.records.map(row => row.name))
  }
  const view = mountCore(ListView, props('roles'), dialog ? {} : { slots: { collection } })
  await vi.waitFor(() => expect(view.text()).toContain('First'))
  return {
    view, run, load,
    remove: (row = first) => actions.deleteRecord!(row),
    state: (row = first) => actions.deleteState(row),
    async rebind(key = 'other') {
      const reads = load.mock.calls.length
      await view.setProps(props(key))
      await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(reads + 1))
      await vi.waitFor(() => expect(view.text()).toContain('First'))
    },
  }
}

async function failedRefresh() {
  const mounted = await mountDelete()
  mounted.load.mockRejectedValueOnce(new Error('List failed'))
  await expect(mounted.remove()).rejects.toMatchObject({ writeOutcome: 'confirmed' })
  expect(mounted.state()).toMatchObject(confirmed)
  return mounted
}

afterEach(() => vi.restoreAllMocks())

describe('ListView delete outcomes', () => {
  it('blocks a confirmed delete through failed and canceled recovery, then clears it once', async () => {
    const warning = vi.spyOn(toast, 'warning').mockImplementation(() => '')
    const error = vi.spyOn(toast, 'error').mockImplementation(() => '')
    const { run, load, state, view } = await failedRefresh()
    expect(view.text()).toContain('First')
    expect(state(second).disabled).toBe(false)
    expect(error).not.toHaveBeenCalled()

    load.mockRejectedValueOnce(new Error('Recovery failed'))
    await state().refresh!()
    expect(state()).toMatchObject(confirmed)
    expect(warning).toHaveBeenCalledOnce()

    const canceled = Promise.withResolvers<typeof list>()
    load.mockReturnValueOnce(canceled.promise)
    const retry = state().refresh!()
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(4))
    await view.runtime.queryClient.cancelQueries()
    canceled.resolve(list)
    await retry
    expect(state()).toMatchObject(confirmed)

    const recovery = Promise.withResolvers<typeof list>()
    load.mockReturnValueOnce(recovery.promise)
    const refresh = state().refresh!
    const retries = [refresh(), refresh()]
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(5))
    recovery.resolve({ data: [first, second] })
    await Promise.all(retries)
    expect(state()).toMatchObject(ready)
    expect(view.text()).toContain('Second')
    expect(warning).toHaveBeenCalledOnce()
    expect(run).toHaveBeenCalledOnce()
  })

  it.each(['success', 'rejection'])('settles stale %s for the original owner', async settlement => {
    const request = Promise.withResolvers<unknown>()
    const { run, remove, state, rebind } = await mountDelete()
    run.mockReturnValueOnce(request.promise)
    const pending = remove()
    expect(state()).toMatchObject({ disabled: true, pending: true })
    await expect(remove()).rejects.toMatchObject({ message: 'A delete request is already in progress.' })
    expect(run).toHaveBeenCalledOnce()
    await rebind()
    expect(state()).toMatchObject(ready)
    if (settlement === 'success') {
      request.resolve(undefined)
      await expect(pending).resolves.toBeUndefined()
    } else {
      request.reject(new Error('Rejected'))
      await expect(pending).rejects.toMatchObject({ message: 'Rejected' })
    }
    await rebind('roles')
    await vi.waitFor(() => expect(state()).toMatchObject(ready))
    expect(run).toHaveBeenCalledOnce()
  })

  it.each(['rebind', 'unmount'])('keeps a late confirmation silent after %s', async change => {
    const request = Promise.withResolvers<unknown>()
    const feedback = (['success', 'warning', 'error'] as const).map(kind => vi.spyOn(toast, kind).mockImplementation(() => ''))
    const { view, run, rebind } = await mountDelete(undefined, true)
    run.mockReturnValueOnce(request.promise)
    const dialog = () => document.querySelector('[role="dialog"]')
    async function open() {
      view.find('tbody button[aria-label="Delete"]')!.click()
      await vi.waitFor(() => expect(dialog()).not.toBeNull())
    }
    await open()
    const buttons = [...dialog()!.querySelectorAll('button')]
    buttons.find(b => b.textContent?.trim() === 'Delete')!.click()
    await vi.waitFor(() => expect(run).toHaveBeenCalledOnce())
    if (change === 'rebind') {
      await rebind()
      await open()
      request.resolve(undefined)
    } else {
      view.unmount()
      request.reject(new Error('Rejected'))
    }
    await flush()
    if (change === 'rebind') expect(dialog()).not.toBeNull()
    for (const notification of feedback) expect(notification).not.toHaveBeenCalled()
  })

  it.each(['rebind', 'unmount'])('ignores late recovery after %s', async change => {
    const warning = vi.spyOn(toast, 'warning').mockImplementation(() => '')
    const { view, load, state, rebind } = await failedRefresh()
    const pending = Promise.withResolvers<typeof list>()
    load.mockReturnValueOnce(pending.promise)
    const recovery = state().refresh!()
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(3))
    if (change === 'rebind') {
      await rebind()
      pending.resolve(list)
    } else {
      view.unmount()
      pending.reject(new Error('Late failure'))
    }
    await recovery
    if (change === 'rebind') expect(state().disabled).toBe(false)
    expect(warning).not.toHaveBeenCalled()
  })

  it('retains independent post-write outcomes across query and row replacement', async () => {
    const third = { ...first, id: '3', name: 'Third' }
    const { view, remove, state, run, load } = await mountDelete(async row => {
      if (row.id !== '3') throw Object.assign(new Error('Refresh failed'), { postWrite: true, retryable: false })
      return row.id
    })
    await expect(remove()).rejects.toMatchObject({ message: 'Refresh failed', postWrite: true, retryable: false })
    const replacement = { ...first, name: 'Refreshed', reversed: true }
    load.mockResolvedValue({ data: [replacement, second, third] })
    await view.setProps({ table: { resource: 'roles', namespace: 'next', columns: { name: {} }, query: { page: 2 }, load } })
    await vi.waitFor(() => expect(view.text()).toContain('Refreshed'))
    expect(state(replacement)).toMatchObject({ disabled: true, pending: false, error: { message: 'Refresh failed', postWrite: true } })
    await expect(remove(replacement)).rejects.toMatchObject({ postWrite: true })
    expect(run).toHaveBeenCalledOnce()
    await expect(remove(second)).rejects.toMatchObject({ postWrite: true })
    expect(state(replacement).disabled).toBe(true)
    expect(state(second).disabled).toBe(true)
    await expect(remove(third)).resolves.toBe('3')
    expect(run).toHaveBeenCalledTimes(3)
    expect(state(third)).toMatchObject(ready)
  })

  it('keeps a normalized pre-write failure retryable', async () => {
    const { run, state, remove } = await mountDelete(async () => 'deleted')
    run.mockRejectedValueOnce(new Error('Rejected'))
    await expect(remove()).rejects.toMatchObject({ message: 'Rejected' })
    expect(state()).toMatchObject(ready)
    await expect(remove()).resolves.toBe('deleted')
    expect(run).toHaveBeenCalledTimes(2)
  })
})
