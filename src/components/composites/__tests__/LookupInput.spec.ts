import { describe, expect, it, vi } from 'vitest'
import type { CollectionLoadContext, CollectionResult } from '../../../contracts'
import { createFrameworkQueryClient } from '../../../query/client'
import { defineResource } from '../../../resources/defineResource'
import { useResource } from '../../../resources/useResource'
import { mountLookup, options, type Option } from './lookupHarness'

function row(view: ReturnType<typeof mountLookup>, index = 0) {
  return view.dialog()?.querySelectorAll<HTMLTableRowElement>('tbody tr')[index]!
}

describe('LookupInput selection labels', () => {
  it('shares resource reads, isolates scopes and actions, and refreshes through the resource owner', async () => {
    let name = 'Before'
    const load = vi.fn(async () => ({ data: [{ id: 'one', name }] }))
    const otherLoad = vi.fn(async () => ({ data: [{ id: 'other', name: 'Other action' }] }))
    const resource = defineResource({ key: 'lookup-sharing', identity: (record: Option) => record.id })
    const dataset = { key: resource.key, operation: 'dataset', load }
    const otherAction = { key: resource.key, operation: 'other', load: otherLoad }
    const queryClient = createFrameworkQueryClient({ retry: 0, staleTime: Infinity })
    const first = mountLookup({ open: true, source: dataset, queryClient })
    const second = mountLookup({ open: true, source: dataset, queryClient })
    const isolated = mountLookup({
      open: true,
      source: dataset,
      searchParameters: { tenant: 'isolated' },
      queryClient,
    })
    const other = mountLookup({
      open: true,
      source: otherAction,
      searchParameters: { tenant: 'isolated' },
      queryClient,
    })

    await vi.waitFor(() => {
      expect(row(first)?.textContent).toContain('Before')
      expect(row(second)?.textContent).toContain('Before')
      expect(row(isolated)?.textContent).toContain('Before')
      expect(row(other)?.textContent).toContain('Other action')
    })
    expect(load).toHaveBeenCalledTimes(2)
    expect(otherLoad).toHaveBeenCalledOnce()

    name = 'After'
    await first.app.runWithContext(() => useResource(resource)).invalidate()
    await vi.waitFor(() => {
      expect(row(first)?.textContent).toContain('After')
      expect(row(second)?.textContent).toContain('After')
      expect(row(isolated)?.textContent).toContain('After')
    })
    expect(load).toHaveBeenCalledTimes(4)
  })

  it('hydrates initial and replacement IDs while closed and loads the list on open', async () => {
    const initial = Promise.withResolvers<Option>()
    const load = vi.fn(async () => ({ data: options, meta: { total: 2, page: 1, pageSize: 5 } }))
    const loadDetail = vi.fn(({ id }) => id === 'one' ? initial.promise : Promise.resolve(options[1]))
    const view = mountLookup({ model: 'one', load, loadDetail, searchParameters: { parentId: 'parent' } })
    expect(view.display()).toBe('1 Selected')
    initial.resolve(options[0]!)
    await vi.waitFor(() => expect(view.display()).toBe('Option one'))
    expect(loadDetail).toHaveBeenCalledWith({
      id: 'one', searchParameters: { parentId: 'parent' }, signal: expect.any(AbortSignal),
    })

    view.model.value = 'two'
    await vi.waitFor(() => expect(view.display()).toBe('Option two'))
    expect(loadDetail).toHaveBeenCalledTimes(2)
    expect(load).not.toHaveBeenCalled()

    view.open()
    await vi.waitFor(() => expect(row(view)?.textContent).toContain('Option one'))
    expect(load).toHaveBeenCalledExactlyOnceWith({
      query: { page: 1, pageSize: 5 },
      searchParameters: { parentId: 'parent' },
      signal: expect.any(AbortSignal),
    })
  })

  it('cancels stale option loads when contextual search parameters change', async () => {
    let resolveFirst!: (result: CollectionResult<Option>) => void
    let firstSignal: AbortSignal | undefined
    const first = new Promise<CollectionResult<Option>>((resolve) => { resolveFirst = resolve })
    const load = vi.fn(({ searchParameters, signal }: CollectionLoadContext) => {
      if (searchParameters?.parentId === 'first') {
        firstSignal = signal
        return first
      }
      return Promise.resolve({ data: [options[1]], meta: { total: 1, page: 1, pageSize: 5 } })
    })
    const view = mountLookup({ open: true, load, searchParameters: { parentId: 'first' } })
    await view.flush()

    view.setProps({ searchParameters: { parentId: 'second' } })
    await view.flush()
    resolveFirst({ data: [options[0]], meta: { total: 1, page: 1, pageSize: 5 } })
    await view.flush()

    expect(firstSignal?.aborted).toBe(true)
    expect(row(view)?.textContent).toContain('Option two')
  })

  it('emits selected multi records without scalar conversion', async () => {
    const view = mountLookup({ open: true, multi: true })

    await view.flush()
    row(view).click()
    view.save().click()
    await view.flush()

    expect(view.model.value).toEqual([options[0]])
    expect(view.display()).toBe('Option one')
    expect(view.host.querySelector('tbody tr')?.textContent).toContain('Option one')
  })

  it('keeps initial multi records and does not hydrate them as scalar IDs', async () => {
    const loadDetail = vi.fn(async ({ id }) => options.find((item) => item.id === id))
    const view = mountLookup({ model: [options[0]], multi: true, loadDetail })
    await view.flush()

    expect(loadDetail).not.toHaveBeenCalled()
    expect(view.display()).toBe('Option one')
    expect(view.host.querySelector('tbody tr')?.textContent).toContain('Option one')
  })

  it('preserves multi-selection records without display-only fields', async () => {
    const selection = [{ id: 'one' }]
    const view = mountLookup({ model: selection, multi: true })
    await view.flush()

    expect(view.model.value).toEqual(selection)
    expect(view.display()).toBe('1 Selected')
    expect(view.host.querySelectorAll('tbody tr')).toHaveLength(1)
  })

  it('uses an incoming object label without loadDetail', async () => {
    const loadDetail = vi.fn(async () => options[0])
    const view = mountLookup({ model: options[0], loadDetail })
    await view.flush()

    expect(view.display()).toBe('Option one')
    expect(loadDetail).not.toHaveBeenCalled()
  })

  it('falls back to Selected when scalar hydration is unavailable', async () => {
    const view = mountLookup({ model: 'one' })
    await view.flush()

    expect(view.display()).toBe('1 Selected')
  })

  it.each([null, ''])('shows the placeholder without hydration for %s', async (model) => {
    const loadDetail = vi.fn(async () => options[0])
    const view = mountLookup({ model, placeholder: 'Choose option', loadDetail })
    await view.flush()

    expect(view.display()).toBe('Choose option')
    expect(loadDetail).not.toHaveBeenCalled()
  })

})
