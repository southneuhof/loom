import { describe, expect, it, vi } from 'vitest'
import { defineComponent, shallowRef } from 'vue'
import { z } from 'zod/v4'
import type { DetailProps } from '../contracts'
import { mountCore, flush } from './harness'
import { useCollection } from '../useCollection'
import { useRecord } from '../useRecord'

const schema = z.object({ id: z.number(), name: z.string() })
const detail = { schema, fields: { name: { label: 'Name' } } }
const record = { id: 1, name: 'Current' }

function mountReader<T>(read: () => T) {
  let reader!: T
  mountCore(defineComponent({
    props: { data: String, load: String },
    setup() {
      reader = read()
      return () => null
    },
  }), { data: 'Page metadata', load: 'Page operation' })
  return reader
}

describe('reader source and query ownership', () => {
  it('switches between supplied data and a loader without fetching in data mode', async () => {
    const load = vi.fn(async () => ({ id: 2, name: 'Remote' }))
    const source = shallowRef<DetailProps<typeof record>>({ ...detail, data: record })
    const reader = mountReader(() => useRecord(() => source.value))
    expect(reader.record.value).toEqual(record)

    source.value = { ...detail, id: 2, load }
    await flush(12)
    expect(reader.record.value?.name).toBe('Remote')
    expect(load).toHaveBeenCalledOnce()

    source.value = { ...detail, data: { id: 3, name: 'Replacement' } }
    await flush()
    await reader.refresh()
    expect(reader.record.value?.name).toBe('Replacement')
    expect(load).toHaveBeenCalledOnce()
  })

  it('keeps a loaded record visible after a failed background refresh', async () => {
    const load = vi.fn().mockResolvedValueOnce(record).mockRejectedValueOnce(new Error('Refresh failed'))
    const reader = mountReader(() => useRecord(() => ({ ...detail, id: 1, load })))
    await flush()
    expect(reader.record.value).toEqual(record)
    await expect(reader.refresh()).rejects.toThrow('Refresh failed')
    await flush()
    expect(reader.record.value).toEqual(record)
    expect(reader.error.value?.message).toBe('Refresh failed')
    expect(reader.loading.value).toBe(false)
    expect(reader.empty.value).toBe(false)
  })

  it('refreshes the current query and resets to the initial page', async () => {
    const pages: unknown[] = []
    const reader = mountReader(() => useCollection(() => ({
      namespace: 'collection-test',
      load: ({ query }) => {
        pages.push(query.page)
        return { data: [{ page: query.page }] }
      },
    })))
    await flush()
    expect(reader.records.value).toEqual([{ page: 1 }])
    reader.updateQuery({ page: 2 })
    await flush()
    expect(reader.records.value).toEqual([{ page: 2 }])
    await reader.refresh()
    expect(pages).toEqual([1, 2, 2])
    reader.resetQuery()
    await flush()
    expect(reader.records.value).toEqual([{ page: 1 }])
  })
})
