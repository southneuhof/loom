import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { z } from 'zod'
import { z as z4 } from 'zod/v4'
import Table from '../Table.vue'
import { createMemoryQueryLocationAdapter } from '../../../adapters/projectAdapters'
import { flush, mountCore } from './harness'

const schema = z.object({ name: z.string(), status: z.string() })
const columns = { name: { label: 'Nama', sortable: true }, status: { label: 'Status' } }
const rows = [
  { name: 'Admin', status: 'open' },
  { name: 'Editor', status: 'closed' },
]

describe('Table core', () => {
  it('loads only validated query output and preserves framework paging', async () => {
    const load = vi.fn((_context: { query: { status: string } }) => ({ data: rows, meta: { totalPage: 2, total: 20 } }))
    const publish = vi.fn()
    const view = mountCore(Table, {
      schema, columns: { name: { label: 'Name' } },
      query: { status: 'invalid' },
      querySchema: z.object({ status: z.enum(['active']) }),
      load,
      'onUpdate:query': publish,
    })
    await flush(12)

    expect(load).not.toHaveBeenCalled()
    expect(view.find('[role="alert"]')?.textContent).toContain('[loom][SURFACE_OPTION_INVALID] Collection query does not match querySchema at "status".')
    await view.setProps({
      query: { status: 'active', page: 2, pageSize: 10, unsupported: 'drop' },
    })
    await vi.waitFor(() => expect(view.text()).toContain('Admin'))
    expect(load.mock.calls[0]?.[0].query).toEqual({ status: 'active', page: 2, pageSize: 10 })

    view.exposed().updateQuery({ status: 'invalid' })
    expect(publish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ status: 'invalid' }))
    await view.setProps({ query: publish.mock.lastCall?.[0] })
    await flush()
    expect(view.text()).not.toContain('Admin')
    expect(view.find('[role="alert"]')?.textContent).toContain('Collection query does not match querySchema')
    expect(load).toHaveBeenCalledOnce()
  })

  it('checks sortable columns against finite sort choices from the bound query schema', async () => {
    const recordSchema = z4.object({ name: z4.string(), createdAt: z4.string() })
    const data = [{ name: 'Ada', createdAt: '2026-09-25' }]
    const columns = { createdAt: { label: 'Created at', sortable: true, sortKey: 'createdAt' } }

    expect(() => mountCore(Table, {
      schema: recordSchema,
      columns,
      data,
      querySchema: z4.object({ sort: z4.enum(['name']) }),
    })).toThrow('[loom][SURFACE_OPTION_INVALID] Table column "createdAt" member "sortKey" must be a key in the bound query schema.')

    const accepted = mountCore(Table, {
      schema: recordSchema,
      columns,
      data,
      querySchema: z4.object({ sort: z4.enum(['createdAt']) }),
    })
    await flush()
    expect(accepted.all('th').map((cell) => cell.textContent)).toEqual(['Created at'])
  })

  it('keeps a supplied query controlled even when a namespace exists', async () => {
    const location = createMemoryQueryLocationAdapter()
    const updates = vi.fn()
    const view = mountCore(Table, {
      schema, columns, namespace: 'roles',
      query: { page: 1, pageSize: 10 },
      load: () => ({ data: rows, meta: { total: 40, pageSize: 10, totalPage: 4 } }),
      'onUpdate:query': updates,
    }, { adapters: { query: location } })
    await flush()

    view.all('nav button')[1].click()
    await flush()
    expect(updates).toHaveBeenCalledTimes(1)
    expect(updates).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }))
    expect(view.text()).toContain('1 / 4')
    expect(location.read('roles')).toEqual({})

    await view.setProps({ query: { page: 3, pageSize: 10 } })
    await flush()
    expect(view.text()).toContain('3 / 4')
  })

  it('toggles sort direction and resets to the first page', async () => {
    const load = vi.fn(() => ({ data: rows }))
    const view = mountCore(Table, { schema, columns, load })
    await flush()
    for (const order of ['asc', 'desc']) {
      view.find('th button')!.click()
      await flush()
      expect(load.mock.calls.at(-1)?.[0].query).toMatchObject({ sort: 'name', order, page: 1 })
    }
  })

  it('keeps pagination one-based, within server bounds, and resets it when the page size changes', async () => {
    const view = mountCore(Table, {
      schema, columns,
      load: () => ({ data: rows, meta: { total: 20, pageSize: 10, totalPage: 2 } }),
    }, {
      slots: {
        'page-size-control': ({ setPageSize }) => h('button', {
          onClick: () => {
            if (typeof setPageSize === 'function') setPageSize(5)
          },
        }, 'Show 5 rows'),
      },
    })
    await flush()

    const [previous, next, showFive] = view.all('nav button') as HTMLButtonElement[]
    expect(previous.disabled).toBe(true)
    next.click()
    await flush()
    expect(view.exposed().query).toMatchObject({ page: 2 })
    expect((view.all('nav button')[1] as HTMLButtonElement).disabled).toBe(true)
    view.all('nav button')[1].click()
    await flush()
    expect(view.exposed().query).toMatchObject({ page: 2 })
    showFive.click()
    await flush()
    expect(view.exposed().query).toMatchObject({ page: 1, pageSize: 5 })
  })

  it('renders row actions in a separate column without emitting row clicks', async () => {
    const onRowClick = vi.fn()
    const view = mountCore(
      Table,
      { schema, columns, data: rows, 'onRow-click': onRowClick },
      { slots: { 'row-actions': ({ record }) => h('button', { class: 'row-action' }, String((record as typeof rows[number]).name)) } },
    )
    await flush()

    const actionCells = view.all('tbody td:last-child')
    expect(view.all('th').map((cell) => cell.textContent?.trim())).toEqual(['Nama', 'Status', ''])
    expect(actionCells.map(cell => cell.textContent)).toEqual(['Admin', 'Editor'])
    view.find<HTMLButtonElement>('.row-action')!.click()
    expect(onRowClick).not.toHaveBeenCalled()
    view.find('tbody tr:first-child td:first-child')!.click()
    expect(onRowClick).toHaveBeenCalledWith(rows[0], 0)
  })
})
