import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { z } from 'zod'
import type { CollectionSlotProps, TableProps } from '../../core/contracts'
import type { CollectionLoadContext, CollectionResult } from '../../../contracts'
import { createMemoryQueryLocationAdapter } from '../../../adapters/projectAdapters'
import type { ListFilterField, ListViewSlotActions } from '../contracts'
import type { QueryValues } from '../../../query/contracts'
import ListView from '../ListView.vue'
import SelectInput from '../../inputs/SelectInput.vue'
import TextInput from '../../inputs/TextInput.vue'
import { flush, mountCore } from '../../core/__tests__/harness'
import { defineResource } from '../../../resources/defineResource'

const tableProps = {
  schema: z.object({ name: z.string() }),
  columns: { name: { label: 'Nama', read: (record: { name: string }) => record.name } },
  data: [{ name: 'Admin' }],
}

function mountControlledListView(props: Record<string, unknown>) {
  const table = props.table as Record<string, unknown>
  const query = ref<QueryValues>({ ...(table.query as QueryValues) })
  const contexts: QueryValues[] = []
  const updates: QueryValues[] = []
  const load = ({ query }: { query: QueryValues }) => {
    contexts.push({ ...query })
    return { data: tableProps.data }
  }
  const Host = defineComponent({
    setup: () => () => h(ListView, {
      ...props,
      table: { schema: tableProps.schema, columns: tableProps.columns, load, ...table, query: query.value },
      'onUpdate:query': (value: QueryValues) => { updates.push({ ...value }); query.value = { ...value } },
    }),
  })
  return { view: mountCore(Host, {}), query, updates, contexts }
}


afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const button = (label: string) => [...document.querySelectorAll('button')].find(node => node.textContent === label)!
const field = (key: string) => document.querySelector<HTMLInputElement>(`[id$="-field-${key}"]`)!

async function type(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await flush()
}

async function click(element: HTMLElement) {
  element.click()
  await flush()
}

const columnsTable = {
  namespace: 'roles',
  schema: z.object({ name: z.string(), status: z.string() }),
  columns: { name: { label: 'Name' }, status: { label: 'Status' } },
  data: [{ name: 'Admin', status: 'active' }],
  footerRows: [{ key: 'summary', cells: { status: { text: 'One active role' } } }],
}

describe('ListView', () => {
  it('opens matching branches when search results arrive and permits collapse', async () => {
    const { view, query } = mountControlledListView({
      table: {
        schema: tableProps.schema, columns: tableProps.columns, query: {},
        load: async () => ({ data: [{ name: 'Group' }] }),
      },
      tree: {
        rowKey: 'name', treeColumn: 'name', expandOnSearch: true,
        children: (row: { name: string }) => row.name === 'Group' ? [{ name: 'Admin' }] : [],
      },
    })
    await flush()
    expect(view.text()).toContain('Group')
    expect(view.text()).not.toContain('Admin')
    query.value = { search: 'Admin' }
    await flush()
    expect(view.all('tbody tr')).toHaveLength(2)
    await click(view.find<HTMLButtonElement>('button[aria-expanded="true"]')!)
    expect(view.all('tbody tr')).toHaveLength(1)
    query.value = { search: 'Adm' }
    await flush()
    expect(view.all('tbody tr')).toHaveLength(2)
    query.value = {}
    await flush()
    expect(view.all('tbody tr')).toHaveLength(1)
  })

  it('renders the heading and context above a plain table with a custom cell', async () => {
    const view = mountCore(ListView, {
      title: 'Role', description: 'Manage roles.', table: tableProps, bodyVariant: 'plain',
    }, {
      slots: {
        context: () => h('div', 'List summary'),
        'cell:name': scope => h('strong', String((scope as { value: unknown }).value)),
      },
    })
    await flush()
    expect(view.all('h1').map(node => node.textContent)).toEqual(['Role'])
    expect(view.text()).toContain('Manage roles.')
    expect(view.text()).toContain('List summary')
    expect(view.all('th').map(cell => cell.textContent)).toEqual(['Nama'])
    expect(view.find('strong')?.textContent).toBe('Admin')
    expect(view.find('.is-list-view-body')?.classList.contains('bg-surface-container')).toBe(false)
  })

  it.each(['debounce', 'unmount', 'namespace'])('saves final column visibility on %s', async event => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const values = new Map<string, string>()
    const setItem = vi.fn((key: string, value: string) => values.set(key, value))
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem,
      removeItem: (key: string) => values.delete(key),
      get length() { return values.size },
    })
    const key = 'is-framework:roles:table:visible-columns'
    const view = mountCore(ListView, { table: columnsTable })
    const cells = (selector: string) => view.all(selector).map(cell => cell.textContent)
    await flush()
    await click(view.find('[aria-label="Columns"]')!)
    await vi.advanceTimersByTimeAsync(0)
    const status = document.querySelectorAll<HTMLElement>('[role="dialog"] [role="switch"]')[1]!
    await click(status)
    expect(cells('th')).toEqual(['Name'])
    await click(status)
    expect(cells('th')).toEqual(['Name', 'Status'])
    await click(status)
    expect(cells('tfoot td')).toEqual([''])
    expect(setItem).not.toHaveBeenCalled()

    if (event === 'unmount') {
      view.unmount()
      expect(setItem).toHaveBeenCalledOnce()
    }
    if (event === 'namespace') {
      await view.setProps({ table: { ...columnsTable, namespace: 'next' } })
      await flush()
      expect(cells('tfoot td')).toEqual(['', 'One active role'])
    }
    await vi.advanceTimersByTimeAsync(200)
    expect(setItem).toHaveBeenCalledExactlyOnceWith(key, JSON.stringify({ known: ['name', 'status'], visible: ['name'] }))

    if (event === 'debounce') {
      await click(status)
      await click(button('Reset columns'))
      await vi.advanceTimersByTimeAsync(200)
      expect(setItem).toHaveBeenCalledOnce()
      expect(values.has(key)).toBe(false)
    }
  })

  it('lets slots replace the header and the body entirely', async () => {
    const view = mountCore(
      ListView,
      { title: 'Role', table: tableProps },
      {
        slots: {
          header: () => h('h2', 'Judul khusus'),
          body: () => h('p', 'Badan khusus'),
        },
      },
    )
    await flush()

    expect(view.find('h1')).toBeNull()
    expect(view.text()).toContain('Judul khusus')
    expect(view.text()).toContain('Badan khusus')
    expect(view.find('table')).toBeNull()
  })

  it('renders the custom empty slot after the loader returns no records', async () => {
    const view = mountCore(ListView, { table: { columns: tableProps.columns, load: () => ({ data: [] }) } }, {
      slots: { empty: () => h('p', 'No roles match your search.') },
    })
    await vi.waitFor(() => expect(view.text()).toContain('No roles match your search.'))
    expect(view.find('table')).toBeNull()
  })

  it('keeps one loader, query, and records when switching table and custom views', async () => {
    const calls: Record<string, unknown>[] = []
    const presentation = ref<'table' | 'custom'>('table')
    const initialQuery = { page: 1, pageSize: 10 }
    const query = ref<QueryValues>({ ...initialQuery })
    const updates: QueryValues[] = []
    let customState: (CollectionSlotProps<{ name: string }, QueryValues>) | undefined
    const table: TableProps<{ name: string }, QueryValues> = {
      namespace: 'browser-custom-list',
      schema: z.object({ name: z.string() }),
      columns: { name: { label: 'Name' } },
      load: ({ query: currentQuery }: CollectionLoadContext<QueryValues>): CollectionResult<{ name: string }> => {
        calls.push({ ...currentQuery })
        const page = Number(currentQuery.page ?? 1)
        return { data: [{ name: `Role ${page}` }], meta: { total: 2, totalPage: 2 } }
      },
    }

    const { host } = mountCore({
      render() {
        const slots = presentation.value === 'custom'
          ? {
              collection: (state: CollectionSlotProps<{ name: string }, QueryValues>) => {
                customState = state
                return h('div', [
                  h('p', { 'data-custom-record': '' }, String(state.records[0]?.name ?? '')),
                  h('button', { 'data-next-page': '', onClick: () => state.updateQuery({ page: 2 }) }, 'Next page'),
                ])
              },
            }
          : undefined
        return h(
          ListView,
          {
            title: 'Roles',
            table: { ...table, query: query.value },
            'onUpdate:query': (values: QueryValues) => {
              updates.push(values)
              query.value = { ...values }
            },
          },
          slots,
        )
      },
    }, {})

    await flush(12)
    expect(calls).toHaveLength(1)
    expect(host.querySelector('table')).not.toBeNull()

    presentation.value = 'custom'
    await flush(12)
    expect(calls).toHaveLength(1)
    expect(host.querySelector('[data-custom-record]')?.textContent).toBe('Role 1')

    host.querySelector<HTMLButtonElement>('[data-next-page]')!.click()
    await flush(12)
    expect(calls).toHaveLength(2)
    expect(calls[1]).toMatchObject({ page: 2, pageSize: 10 })
    expect(updates).toEqual([{ page: 2, pageSize: 10 }])
    expect(initialQuery).toEqual({ page: 1, pageSize: 10 })
    expect(query.value).toEqual({ page: 2, pageSize: 10 })
    expect(host.querySelector('[data-custom-record]')?.textContent).toBe('Role 2')

    await customState!.refresh()
    await flush(12)
    expect(calls).toHaveLength(3)
    expect(updates).toHaveLength(1)

    presentation.value = 'table'
    await flush(12)
    expect(calls).toHaveLength(3)
    expect(host.querySelector('table')).not.toBeNull()
  })

  it('keeps query ownership across namespace and controlled mode changes', async () => {
    const adapter = createMemoryQueryLocationAdapter()
    const restore = adapter.write.bind(adapter)
    const saved = (page: number, search: string) => ({ page, pageSize: 10, search })
    restore('roles-primary', saved(2, 'primary'))
    restore('roles-archive', saved(4, 'archive'))
    const write = vi.spyOn(adapter, 'write')
    const namespace = ref('roles-primary')
    const controlled = ref(false)
    const parentQuery = ref(saved(8, 'controlled'))
    const updates = vi.fn((next: QueryValues) => {
      if (controlled.value) parentQuery.value = saved(Number(next.page), String(next.search))
    })
    const load = vi.fn(({ query }: CollectionLoadContext<QueryValues>) => ({ data: [{ name: `Role ${query.page}` }] }))
    const view = mountCore({
      render: () => h(ListView, {
        table: { columns: { name: {} }, namespace: namespace.value, query: controlled.value ? parentQuery.value : undefined, load },
        'onUpdate:query': updates,
      }, {
        collection: ({ query, records, updateQuery }: CollectionSlotProps<{ name: string }>) => h('div', [
          h('p', records[0]?.name),
          h('button', { onClick: () => updateQuery({ page: Number(query.page) + 1 }) }, 'Advance collection'),
        ]),
      }),
    }, {}, { adapters: { query: adapter } })

    async function expectPage(page: number, search: string, reads: number) {
      await vi.waitFor(() => expect(view.text()).toContain(`Role ${page}`))
      expect(load).toHaveBeenCalledTimes(reads)
      expect(load.mock.lastCall?.[0].query).toEqual(saved(page, search))
    }
    const advance = () => view.all('button').find(button => button.textContent === 'Advance collection')!.click()

    await expectPage(2, 'primary', 1)
    advance()
    await expectPage(3, 'primary', 2)
    expect(write).toHaveBeenCalledExactlyOnceWith('roles-primary', saved(3, 'primary'))
    expect(updates).toHaveBeenCalledExactlyOnceWith(saved(3, 'primary'))

    namespace.value = 'roles-archive'
    await expectPage(4, 'archive', 3)
    advance()
    await expectPage(5, 'archive', 4)
    expect(write).toHaveBeenLastCalledWith('roles-archive', saved(5, 'archive'))
    expect(updates).toHaveBeenCalledTimes(2)

    controlled.value = true
    await expectPage(8, 'controlled', 5)
    advance()
    await expectPage(9, 'controlled', 6)
    expect(parentQuery.value).toEqual(saved(9, 'controlled'))
    expect(updates).toHaveBeenLastCalledWith(saved(9, 'controlled'))
    expect(write).toHaveBeenCalledTimes(2)

    controlled.value = false
    await expectPage(5, 'archive', 7)
    expect(updates).toHaveBeenCalledTimes(3)
    restore('roles-archive', saved(6, 'back'))
    await expectPage(6, 'back', 8)
    expect(updates).toHaveBeenLastCalledWith(saved(6, 'back'))
    expect(write).toHaveBeenCalledTimes(2)
    expect(view.find<HTMLInputElement>('header input')?.value).toBe('back')
  })

  it('gives custom collections the loaded records and their actions', async () => {
    const load = vi.fn(() => ({ data: [{ id: '1', name: 'Admin' }] }))
    const view = mountCore(ListView, {
      table: { columns: { name: {} }, load },
      createRoute: '/records/create',
      detailRoute: ({ id }: { id: string }) => `/records/${id}`,
      updateRoute: ({ id }: { id: string }) => `/records/${id}/edit`,
      can: (operation: string, record?: { id: string }) => operation === 'delete' && record?.id === '1',
    }, {
      slots: {
        collection: ({ records, actions }: CollectionSlotProps<{ id: string; name: string }> & { actions: ListViewSlotActions<{ id: string; name: string }> }) => {
          const record = records[0]!
          return h('section', [
            h('a', { href: actions.createRoute }, 'Add'),
            h('a', { href: actions.detailRoute && actions.detailRoute(record) }, record.name),
            h('a', { href: actions.updateRoute && actions.updateRoute(record) }, 'Edit'),
            actions.can?.('delete', record) && h('button', 'Delete'),
          ])
        },
      },
    })
    await flush()
    expect(load).toHaveBeenCalledOnce()
    expect(view.find('a[href="/records/1"]')?.textContent).toBe('Admin')
    expect(view.find('a[href="/records/1/edit"]')?.textContent).toBe('Edit')
    expect(view.find('a[href="/records/create"]')?.textContent).toBe('Add')
    expect(view.text()).toContain('Delete')
  })

  it('updates a custom body and its export from search and filter changes', async () => {
    const rows = [{ id: '1', name: 'North Depot', status: 'open' }, { id: '2', name: 'North Office', status: 'closed' }, { id: '3', name: 'South Depot', status: 'open' }]
    const loadExport = vi.fn(async () => [rows[0]!])
    const resource = defineResource({
      key: 'custom-body',
      identity: (row: typeof rows[number]) => row.id,
      fields: { name: { label: 'Site' } },
      exports: { list: { load: loadExport } },
      list: {
        permission: null, columns: ['name'],
        load: ({ query }) => {
          const data = rows.filter(row => (!query.search || row.name.includes(String(query.search))) && (!query.status || row.status === query.status))
          return { data, meta: { page: 1, total: data.length, pageSize: 10 } }
        },
      },
    })
    const view = mountCore(ListView, {
      resource,
      filters: {
        schema: z.object({ status: z.string().optional() }),
        fields: { status: { renderer: 'text' } },
        queryKeys: ['status'],
        toDraft: (query: QueryValues) => ({ status: query.status }),
      },
    }, {
      slots: {
        body: scope => {
          const { records, exportControls } = scope as unknown as CollectionSlotProps<typeof rows[number]> & { exportControls: { openPreview: () => void } }
          return h('section', [
            h('p', { 'data-custom-rows': '' }, records.map(record => record.name).join(', ')),
            h('button', { onClick: exportControls.openPreview }, 'Preview selection'),
          ])
        },
      },
    })
    const body = () => view.find('[data-custom-rows]')?.textContent
    await vi.waitFor(() => expect(body()).toBe('North Depot, North Office, South Depot'))
    const search = view.find<HTMLInputElement>('header input')!
    await type(search, 'North')
    await vi.waitFor(() => expect(body()).toBe('North Depot, North Office'))
    await click(view.find<HTMLButtonElement>('[aria-label="Filter"]')!)
    const filter = field('status')
    await type(filter, 'open')
    await vi.waitFor(() => expect(body()).toBe('North Depot'))
    view.all('button').find(button => button.textContent === 'Preview selection')?.click()
    await vi.waitFor(() => expect(loadExport).toHaveBeenCalledWith(expect.objectContaining({ query: { search: 'North', status: 'open' } })))
  })

  it('resets pagination on search and preserves automatic filter apply, confirmation, and reset', async () => {
    const { view, query, updates, contexts } = mountControlledListView({
      table: { query: { pageSize: 25, page: 3 } },
      filters: {
        schema: z.object({ active: z.string() }),
        fields: { active: { label: 'Aktif', renderer: 'text' } },
        defaults: { active: 'yes' },
        queryKeys: ['active'],
        toDraft: (query: Readonly<Record<string, unknown>>) => typeof query.active === 'string' ? { active: query.active } : {},
      },
    })
    await flush()
    await type(view.find<HTMLInputElement>('header input')!, 'admin')
    await vi.waitFor(() => expect(contexts.at(-1)).toMatchObject({ search: 'admin', page: 1, pageSize: 25 }))
    query.value = { ...query.value, page: 3 }
    await flush()

    const trigger = view.find<HTMLButtonElement>('[aria-label="Filter"]')!
    await click(trigger)
    const filter = field('active')
    await type(filter, 'no')
    expect(contexts.at(-1)).toMatchObject({ active: 'no', search: 'admin', pageSize: 25, page: 1 })
    expect(document.querySelector('[data-slot="popover-content"] [role="status"]')?.textContent).toBe('1 active')

    const appliedCount = updates.length
    await click(button('Apply filters'))
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(updates).toHaveLength(appliedCount)

    await click(trigger)
    await click(button('Reset filter'))
    expect(contexts.at(-1)).toMatchObject({ active: 'yes', search: 'admin', pageSize: 25, page: 1 })
  })

  it('validates reset defaults when the query mapping leaves the displayed draft unchanged', async () => {
    const { view, query, updates, contexts } = mountControlledListView({
      table: { query: { status: 'old', page: 3 } },
      filters: {
        schema: z.object({ selection: z.string() }).transform(({ selection }) => ({ status: selection })),
        fields: { selection: { label: 'Status', renderer: 'text' } },
        defaults: { selection: 'default' },
        queryKeys: ['status'],
        toDraft: () => ({}),
      },
    })
    await flush()

    await click(view.find<HTMLButtonElement>('[aria-label="Filter"]')!)
    expect(field('selection').value).toBe('default')
    const updateCount = updates.length

    await click(button('Reset filter'))

    expect(updates).toHaveLength(updateCount + 1)
    expect(query.value).toMatchObject({ status: 'default', page: 1 })
    expect(contexts.at(-1)).toMatchObject({ status: 'default', page: 1 })
  })

  it('hydrates and commits transformed filters through their declared query mapping', async () => {
    const staleParse = Promise.withResolvers<void>()
    const externalParse = Promise.withResolvers<void>()
    const schema = z.object({ selection: z.string() }).superRefine(({ selection }, context) => {
      if (selection === 'invalid') context.addIssue({ code: 'custom', message: 'Invalid selection.' })
    }).transform(async ({ selection }) => {
      if (selection === 'slow') await staleParse.promise
      if (selection === 'pending') await externalParse.promise
      const normalized = selection.trim()
      return normalized ? { status: normalized } : {}
    })
    const { view, query, updates, contexts } = mountControlledListView({
      table: { query: { search: 'admin', sort: '-name', status: 'old', retained: 'value', page: 3 }, defaultPageSize: 25 },
      filters: {
        schema,
        fields: { selection: { label: 'Status', renderer: 'text' } },
        defaults: { selection: 'default' },
        queryKeys: ['status'],
        toDraft: (query: Readonly<Record<string, unknown>>) => typeof query.status === 'string' ? { selection: query.status } : {},
      },
    })
    await flush()

    await click(view.find<HTMLButtonElement>('[aria-label="Filter"]')!)
    const selection = field('selection')

    expect(selection.value).toBe('old')

    await type(selection, ' active ')
    expect(contexts.at(-1)).toMatchObject({ status: 'active', retained: 'value', search: 'admin', sort: '-name', pageSize: 25, page: 1 })
    expect(selection.value).toBe(' active ')

    const beforeInvalid = updates.length
    await type(selection, 'invalid')
    expect(query.value).toMatchObject({ status: 'active', page: 1 })
    expect(updates).toHaveLength(beforeInvalid)

    const beforeClear = updates.length
    await type(selection, '')
    expect(query.value).not.toHaveProperty('status')
    expect(query.value).toMatchObject({ retained: 'value', search: 'admin', sort: '-name', pageSize: 25, page: 1 })
    expect(updates).toHaveLength(beforeClear + 1)
    expect(contexts.at(-1)).not.toHaveProperty('status')
    expect(contexts.at(-1)).toMatchObject({ retained: 'value', search: 'admin', sort: '-name', pageSize: 25, page: 1 })

    await type(selection, 'slow')

    await type(selection, 'chosen')
    expect(contexts.at(-1)).toMatchObject({ status: 'chosen' })

    staleParse.resolve()
    await flush()
    expect(contexts.at(-1)).toMatchObject({ status: 'chosen' })
    expect(selection.value).toBe('chosen')

    await click(button('Reset filter'))
    expect(selection.value).toBe('old')
    expect(contexts.at(-1)).toMatchObject({ status: 'old', retained: 'value', search: 'admin', sort: '-name', pageSize: 25, page: 1 })

    const beforeReplacement = updates.length
    await type(selection, 'pending')

    query.value = { ...query.value, status: 'external', retained: 'replacement', page: 4 }
    await flush()
    expect(selection.value).toBe('external')
    expect(updates).toHaveLength(beforeReplacement)
    const loadsAfterReplacement = contexts.length

    externalParse.resolve()
    await flush()
    expect(query.value).toMatchObject({ status: 'external', retained: 'replacement', page: 4 })
    expect(contexts).toHaveLength(loadsAfterReplacement)
    expect(updates).toHaveLength(beforeReplacement)
    expect(selection.value).toBe('external')
  })

  it('maps raw URL query values to supported filter drafts without an echo', async () => {
    const rawQuery = { page: 4, count: '3', status: ['active'], retained: 'raw' }
    const { view, query, updates } = mountControlledListView({
      table: { query: rawQuery },
      filters: {
        schema: z.object({ count: z.number().optional(), status: z.string().optional(), category: z.string().optional() }),
        fields: {
          count: { label: 'Count', renderer: 'text' },
          status: { label: 'Status', renderer: 'text' },
          category: { label: 'Category', renderer: 'text' },
        },
        defaults: { count: 8, status: 'default', category: 'default' },
        queryKeys: ['count', 'status', 'category'],
        toDraft: (values: Readonly<Record<string, unknown>>) => ({
          count: typeof values.count === 'string' && /^\d+$/.test(values.count) ? Number(values.count) : undefined,
          status: typeof values.status === 'string' ? values.status : undefined,
          category: typeof values.category === 'string' ? values.category : undefined,
        }),
      },
    })
    await flush()

    await click(view.find<HTMLButtonElement>('[aria-label="Filter"]')!)

    const filterInputs = [...document.querySelectorAll<HTMLInputElement>('.is-form-field input')]
    expect(filterInputs.map((input) => input.value)).toEqual(['3', '', ''])
    expect(query.value).toEqual(rawQuery)
    expect(updates).toHaveLength(0)
  })

  it('reports filter output keys without ownership and leaves the query unchanged', async () => {
    const { view, query, updates, contexts } = mountControlledListView({
      table: { query: { status: 'old', retained: 'value', page: 3 } },
      filters: {
        schema: z.object({ selection: z.string() }).transform(({ selection }) => ({ status: selection, unexpected: 'value' })),
        fields: { selection: { label: 'Status', renderer: 'text' } },
        queryKeys: ['status'],
        toDraft: (values: Readonly<Record<string, unknown>>) => typeof values.status === 'string' ? { selection: values.status } : {},
      },
    })
    const errors: unknown[] = []
    view.app.config.errorHandler = (error) => { errors.push(error) }
    await flush()
    const initialLoads = contexts.length

    await click(view.find<HTMLButtonElement>('[aria-label="Filter"]')!)
    const selection = field('selection')
    await type(selection, 'active')

    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatchObject({ message: expect.stringContaining('filters.queryKeys') })
    expect(query.value).toEqual({ status: 'old', retained: 'value', page: 3 })
    expect(updates).toHaveLength(0)
    expect(contexts).toHaveLength(initialLoads)
  })

  it('reserves page for pagination', () => {
    expect(() => mountCore(ListView, {
      table: tableProps,
      filters: {
        schema: z.object({ page: z.number().optional() }),
        fields: { page: { label: 'Page', renderer: 'number' } },
        queryKeys: ['page'],
        toDraft: () => ({}),
      },
    })).toThrow(/filters.queryKeys.*page/)
  })

  it('omits the filter popover in slot mode and renders label-free inline bindings', async () => {
    const updates: QueryValues[] = []
    const view = mountCore(ListView, {
      title: 'Work Orders',
      filterControls: 'slot',
      table: { ...tableProps, query: { page: 1, pageSize: 10 } },
      filters: {
        schema: z.object({ status: z.string().optional() }),
        fields: {
          status: {
            label: 'Status',
            renderer: 'select',
            props: {
              data: [
                { id: 'open', name: 'Open' },
                { id: 'closed', name: 'Closed' },
              ],
            },
          },
        },
        queryKeys: ['status'],
        toDraft: (current) => ({ status: typeof current.status === 'string' ? current.status : undefined }),
      },
      'onUpdate:query': (next: QueryValues) => updates.push(next),
    }, {
      slots: {
        'inline-filters': ({ field }: { field: (key: 'status') => ListFilterField<string> }) => {
          const status = field('status')
          return h('div', { 'data-quick-filters': '' }, [
            h('span', { 'data-filter-label': '' }, status.label),
            h(SelectInput, status.input),
            ...status.options.map((option) =>
              h('button', { type: 'button', 'data-chip': option.id, onClick: () => status.setValue(option.id) }, option.label),
            ),
          ])
        },
      },
    })
    await flush()

    expect(view.find('[aria-label="Filter"]')).toBeNull()
    expect(view.find('[data-filter-label]')?.textContent).toBe('Status')
    expect(view.find('[data-quick-filters] label')).toBeNull()
    expect(view.find<HTMLInputElement>('input[role="combobox"][aria-label="Status"]')?.placeholder).toBe('Status')
    expect(view.all('[data-chip]').map((node) => node.textContent)).toEqual(['Open', 'Closed'])

    await click(view.find<HTMLButtonElement>('[data-chip="closed"]')!)

    expect(updates.at(-1)).toMatchObject({ status: 'closed', page: 1 })
  })

  it.each([undefined, 'central'])('shares inline and popover filters and resets the depot to %s', async (defaultDepot) => {
    const updates: QueryValues[] = []
    const view = mountCore(ListView, {
      table: tableProps,
      filters: {
        schema: z.object({ status: z.literal('open').optional(), depotId: z.string().optional() }),
        fields: {
          status: { label: 'Status', renderer: 'text', props: { placeholder: 'Work order status' } },
          depotId: { label: 'Depot', renderer: 'text' },
        },
        sections: [{ title: 'Status filters', fields: ['status'] }, { title: 'Depot filters', fields: ['depotId'] }],
        inlineKeys: ['status'],
        defaults: { depotId: defaultDepot },
        queryKeys: ['status', 'depotId'],
        toDraft: (query: Readonly<QueryValues>) => query,
      },
      'onUpdate:query': (query: QueryValues) => updates.push(query),
    }, {
      slots: {
        'inline-filters': ({ field, touch }: { field: (key: 'status') => ListFilterField<string>; touch: (key: 'status') => void }) =>
          h(TextInput, { ...field('status').input, 'onValidation:touch': () => touch('status') }),
      },
    })
    await flush()
    const status = view.find<HTMLInputElement>('input[aria-label="Status"]')!
    const trigger = view.find<HTMLButtonElement>('button[aria-label="Filter"]')!
    const popover = () => document.querySelector('[data-slot="popover-content"]')
    const activeFilters = () => popover()?.querySelector('[role="status"]')

    expect(status.placeholder).toBe('Work order status')
    await type(status, 'open')
    expect(updates.at(-1)).toMatchObject({ status: 'open' })

    await click(trigger)
    expect(popover()?.querySelector('label')?.textContent?.trim()).toBe('Depot')
    expect(popover()?.textContent).not.toContain('Status filters')
    if (defaultDepot === undefined) {
      expect(trigger.getAttribute('data-variant')).toBe('standard')
      expect(activeFilters()).toBeNull()
    }

    const depot = popover()!.querySelector<HTMLInputElement>('input')!
    await type(depot, 'north')
    await click(button('Apply filters'))
    expect(updates.at(-1)).toMatchObject({ status: 'open', depotId: 'north' })
    expect(trigger.getAttribute('data-variant')).toBe('tonal')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    await click(trigger)
    expect(activeFilters()?.textContent).toBe('1 active')

    await type(status, 'invalid')
    status.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    await flush()
    expect(status.getAttribute('aria-invalid')).toBe('true')
    expect(popover()?.querySelector('[role="alert"]')).toBeNull()
    await type(status, 'open')

    await click(button('Reset filter'))
    expect(status.value).toBe('open')
    expect(popover()?.querySelector('input')?.value).toBe(defaultDepot ?? '')
    expect(updates.at(-1)).toMatchObject({ status: 'open' })
    expect(updates.at(-1)?.depotId).toBe(defaultDepot)
    expect(trigger.getAttribute('data-variant')).toBe(defaultDepot === undefined ? 'standard' : 'tonal')
  })

  it('omits the filter popover by default when all filter fields are inline', async () => {
    const view = mountCore(ListView, {
      table: tableProps,
      filters: {
        schema: z.object({ status: z.string().optional() }),
        fields: { status: { label: 'Status', renderer: 'text' } },
        inlineKeys: ['status'],
        queryKeys: ['status'],
        toDraft: () => ({}),
      },
    })
    await flush()
    expect(view.find('button[aria-label="Filter"]')).toBeNull()
  })

  it('downloads the current filters and aborts when access changes', async () => {
    const pending = Promise.withResolvers<void>()
    const run = vi.fn(async (_context: { signal: AbortSignal }) => {})
    const filters = { status: 'reported', search: 'valve' }
    const view = mountCore(ListView, {
      table: { ...tableProps, query: { ...filters, page: 3, pageSize: 20 } },
      export: { formats: [], downloads: [{ label: 'Export CSV', run }] },
    })
    await flush()

    const download = '[aria-label="Export CSV"]'
    await click(view.find(download)!)
    expect(run).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ query: filters, signal: expect.any(AbortSignal) }))
    run.mockRejectedValueOnce(new Error('CSV export failed.'))
    await click(view.find(download)!)
    expect(view.find('[role="alert"]')?.textContent).toContain('CSV export failed.')

    run.mockReturnValueOnce(pending.promise)
    await click(view.find(download)!)
    const signal = run.mock.lastCall?.[0].signal
    expect(signal?.aborted).toBe(false)
    await view.setProps({ exportAccess: () => false })
    expect(signal?.aborted).toBe(true)
    expect(view.find(download)).toBeNull()

    const readUnusedField = vi.fn(() => 'Unused')
    const data = [{ name: 'Admin', get unused() { return readUnusedField() } }]
    await view.setProps({ table: { ...tableProps, data, query: { status: 'ready', page: 2 } } })
    expect(readUnusedField).not.toHaveBeenCalled()
    await view.setProps({ exportAccess: () => true })
    await click(view.find(download)!)
    expect(run).toHaveBeenLastCalledWith(expect.objectContaining({ query: { status: 'ready' } }))
    pending.reject(new Error('Stale export failed.'))
    await flush()
    expect(view.find('[role="alert"]')).toBeNull()
  })
})
