import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { toast } from 'vue-sonner'
import { useLoader } from '../loader'
import { collectionKey, recordKey, resourceOptionsKey } from '../keys'
import { createPageReadiness } from '../readiness'
import { createFrameworkQueryClient, invalidateResourceData } from '../client'
import type { CollectionLoadContext } from '../../contracts'
import { flush } from '../../components/core/__tests__/harness'
import { withApp } from './harness'

afterEach(() => vi.restoreAllMocks())

const context = { query: {}, searchParameters: {} }
const resource = 'roles'
const key = collectionKey({ resource })
const detail = recordKey({ resource, id: 1, variant: 'display' })
const errors = () => vi.spyOn(toast, 'error').mockImplementation(() => '')

describe('loader', () => {
  it('tracks cached reads across navigations until the refresh settles', async () => {
    const page = document.createElement('main')
    const readiness = createPageReadiness(page)
    const pending = Promise.withResolvers<string>()
    const load = vi.fn(() => pending.promise).mockResolvedValueOnce('Admin')
    readiness.begin()
    const { result, app } = withApp(() => useLoader({ key, context, load }), { readiness })
    readiness.settle()
    await vi.waitFor(() => expect(page.dataset.pageState).toBe('ready'))
    readiness.begin()
    readiness.settle()
    const refresh = expect(result.refresh()).rejects.toThrow('Failed')
    for (let frame = 0; frame < 3; frame++) await new Promise<number>(resolve => requestAnimationFrame(resolve))
    expect(page.dataset.pageState).toBe('loading')
    pending.reject(new Error('Failed'))
    await refresh
    await vi.waitFor(() => expect(page.dataset).toMatchObject({ pageState: 'error', pageError: 'Failed' }))
    app.unmount()
  })

  it('shares synchronous reads by key across closures and separates different pages', async () => {
    const load = vi.fn((page: number) => page)
    const { result, app } = withApp(() => [1, 1, 2].map(page => useLoader({
      key: collectionKey({ resource, query: { page } }), context, load: () => load(page),
    })))
    await flush()
    expect(result.map(reader => reader.data.value)).toEqual([1, 1, 2])
    expect(load).toHaveBeenCalledTimes(2)
    app.unmount()
  })

  it.each(['page', 'record', 'unmount', 'disable'])('silences obsolete reads on %s change', async change => {
    const error = errors()
    const id = ref(1)
    const enabled = ref(true)
    const pending = Promise.withResolvers<string>()
    const load = vi.fn(({ signal }: CollectionLoadContext) => id.value === 1 ? pending.promise : 'Current')
    const { result, app } = withApp(() => useLoader({
      key: () => change === 'record'
        ? recordKey({ resource, id: id.value, variant: 'display' })
        : collectionKey({ resource, query: { page: id.value } }),
      enabled, context, load,
    }))
    await flush()
    const signal = load.mock.calls[0][0].signal!
    expect(signal.aborted).toBe(false)
    if (change === 'unmount') app.unmount()
    else if (change === 'disable') enabled.value = false
    else id.value = 2
    await flush()
    pending.reject(new Error('Abandoned'))
    await flush()
    if (change !== 'disable') expect(signal.aborted).toBe(true)
    if (id.value === 2) expect(result.data.value).toBe('Current')
    expect(result.error.value).toBeUndefined()
    expect(error).not.toHaveBeenCalled()
    if (change !== 'unmount') app.unmount()
  })

  it('still reports a failed shared read to the remaining observer', async () => {
    const error = errors()
    const page = ref(1)
    const pending = Promise.withResolvers<string>()
    const read = (getPage: () => number) => useLoader({
      key: () => collectionKey({ resource, query: { page: getPage() } }),
      context, load: () => getPage() === 1 ? pending.promise : 'Current',
    })
    const { result: [current, shared], app } = withApp(() => [read(() => page.value), read(() => 1)])
    page.value = 2
    await flush()
    pending.reject(new Error('Shared failure'))
    await vi.waitFor(() => expect(shared.error.value?.message).toBe('Shared failure'))
    expect(current.data.value).toBe('Current')
    expect(current.error.value).toBeUndefined()
    expect(error).toHaveBeenCalledExactlyOnceWith('Shared failure')
    app.unmount()
  })

  it('reports each terminal error once after retries, even with multiple observers and remounts', async () => {
    const error = errors()
    const load = vi.fn(async () => { throw new Error('Refused') })
    const queryClient = createFrameworkQueryClient()
    queryClient.setDefaultOptions({ queries: { retry: 1, retryDelay: 0, retryOnMount: false } })
    const adapters = { data: { normalizeError: (e: unknown) => ({ message: 'normalized: ' + String(e) }) } }
    const expected = 'normalized: Error: Refused'
    const read = () => useLoader({ key, context, load })
    const first = withApp(() => [read(), read()], { queryClient, adapters })
    await vi.waitFor(() => expect(first.result.map(r => r.error.value?.message)).toEqual([expected, expected]))
    expect(error).toHaveBeenCalledExactlyOnceWith(expected)
    first.app.unmount()
    const { result, app } = withApp(read, { queryClient, adapters })
    await flush()
    expect(load).toHaveBeenCalledTimes(2)
    expect(result.error.value?.message).toBe(expected)
    expect(error).toHaveBeenCalledOnce()
    await expect(result.refresh()).rejects.toThrow('Refused')
    expect(load).toHaveBeenCalledTimes(4)
    expect(error).toHaveBeenCalledTimes(2)
    expect(error).toHaveBeenLastCalledWith(expected)
    app.unmount()
  })

  it('reports a normalized failure only after a disabled read is enabled on the default client', async () => {
    const enabled = ref(false)
    const error = errors()
    const load = vi.fn(async () => { throw { message: 'Refused' } })
    const adapters = { data: { normalizeError: (e: unknown) => ({ message: 'normalized: ' + (e as Error).message }) } }
    const { result, app } = withApp(() => useLoader({ key, context, enabled, load }), { adapters })
    await flush()
    expect(load).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    enabled.value = true
    await vi.waitFor(() => expect(result.error.value?.message).toBe('normalized: Refused'))
    expect(error).toHaveBeenCalledExactlyOnceWith('normalized: Refused')
    app.unmount()
  })

  it('uses externally supplied values without a request and rejects conflicting sources', () => {
    const { result, app } = withApp(() => useLoader({ key, context, data: 'Static', load: undefined }))
    expect(result.data.value).toBe('Static')
    expect(result.fetching.value).toBe(false)
    app.unmount()
    expect(() => withApp(() => useLoader({ key, context, data: 'Static', load: () => 'Other' }))).toThrow('data` and `load')
  })

  it('refreshes every scoped list, option and matching record without affecting other owners', async () => {
    const queryClient = createFrameworkQueryClient({ staleTime: Infinity })
    const scope = { resource, searchParameters: { tenant: 'north' } }
    let version = 1
    const keys = [
      collectionKey({ ...scope, query: { page: 2 } }),
      resourceOptionsKey({ ...scope, operation: 'picker' }),
      recordKey({ ...scope, id: 'admin', variant: 'display' }),
      recordKey({ ...scope, id: 'admin', namespace: 'editor', variant: 'form' }),
      recordKey({ ...scope, id: 'editor', variant: 'display' }),
      collectionKey({ resource: 'users' }),
    ]
    const { app, result } = withApp(() => keys.map(key => useLoader({ key, context, load: () => version })), { queryClient })
    const values = () => result.map(reader => reader.data.value)
    await vi.waitFor(() => expect(values()).toEqual([1, 1, 1, 1, 1, 1]))
    version++
    await invalidateResourceData(queryClient, { resource, id: 'admin' })
    expect(values()).toEqual([2, 2, 2, 2, 1, 1])
    version++
    await invalidateResourceData(queryClient, { resource })
    expect(values()).toEqual([3, 3, 3, 3, 3, 1])
    app.unmount()
  })

  it.each(['list', 'detail'])('waits for the failed sibling %s even when another refresh is canceled', async kind => {
    const error = errors()
    const queryClient = createFrameworkQueryClient({ retry: 0 })
    const sibling = kind === 'detail' ? detail : collectionKey({ resource, namespace: 'other' })
    const pending = Promise.withResolvers<string>()
    const first = vi.fn(({ signal }: CollectionLoadContext) => pending.promise).mockResolvedValueOnce('First')
    const other = vi.fn(() => pending.promise).mockResolvedValueOnce('Other')
    const { result, app } = withApp(() => [
      useLoader({ key, context, load: first }),
      useLoader({ key: sibling, context, load: other }),
    ], { queryClient })
    await vi.waitFor(() => expect(result.map(reader => reader.data.value)).toEqual(['First', 'Other']))
    let settled = false
    const refresh = invalidateResourceData(queryClient, { resource }, kind === 'list').finally(() => { settled = true })
    const rejection = expect(refresh).rejects.toThrow('Sibling failed')
    await vi.waitFor(() => expect(other).toHaveBeenCalledTimes(2))
    await queryClient.cancelQueries({ queryKey: key, exact: true })
    await flush()
    expect(first.mock.calls[1][0].signal?.aborted).toBe(true)
    expect(settled).toBe(false)
    pending.reject(new Error('Sibling failed'))
    await rejection
    if (kind === 'list') expect(error).not.toHaveBeenCalled()
    else expect(error).toHaveBeenCalledExactlyOnceWith('Sibling failed')
    app.unmount()
  })
})
