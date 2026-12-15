import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { z } from 'zod'
import TableContent from '../TableContent.vue'
import { flush, mountCore } from './harness'

type Node = { id: string; name: string; children: Node[] }

const root: Node = {
  id: 'root',
  name: 'Root',
  children: [{ id: 'child', name: 'Child', children: [{ id: 'leaf', name: 'Leaf', children: [] }] }],
}

const contentProps = {
  schema: z.object({ id: z.string(), name: z.string(), children: z.array(z.unknown()) }),
  columns: { name: { label: 'Name' } },
  records: [root],
  loading: false,
  empty: false,
  query: {},
  tree: {
    rowKey: 'id',
    children: (record: Node) => record.children,
    treeColumn: 'name',
  },
  pagination: false,
}

describe('TableContent', () => {
  it('renders the loaded tree through the shared table and exposes local expansion commands', async () => {
    const emitted: string[][] = []
    const refresh = vi.fn()
    const updateQuery = vi.fn()
    const view = mountCore(TableContent, {
      ...contentProps,
      refresh,
      updateQuery,
      'onUpdate:expandedKeys': (keys: string[]) => emitted.push(keys),
    })
    await flush()

    expect(view.all('tbody tr')).toHaveLength(1)
    expect(view.text()).toContain('Root')
    const exposed = view.exposed() as {
      expandAll: () => void
      collapseAll: () => void
      reveal: (keys: readonly string[]) => void
    }
    exposed.reveal(['leaf'])
    await flush()
    expect(view.all('tbody tr')).toHaveLength(3)
    expect(emitted[0]).toEqual(['root', 'child'])
    expect(refresh).not.toHaveBeenCalled()
    expect(updateQuery).not.toHaveBeenCalled()

    exposed.collapseAll()
    await flush()
    expect(view.all('tbody tr')).toHaveLength(1)
    exposed.expandAll()
    await flush()
    expect(view.all('tbody tr')).toHaveLength(3)
  })

  it('spans all rendered columns for a full-width footer on a loaded tree', async () => {
    const view = mountCore(TableContent, {
      ...contentProps,
      footerRows: [{ key: 'total', fullWidth: { text: 'Tree total' } }],
    }, {
      slots: {
        'row-prefix': () => h('span', 'Prefix'),
        'row-actions': () => h('button', 'Open'),
      },
    })
    await flush()

    const footer = view.find<HTMLTableCellElement>('tfoot td')
    expect(footer?.colSpan).toBe(3)
    expect(footer?.textContent).toBe('Tree total')
  })

  it('forwards collection loading and error states to the existing content slots', async () => {
    const view = mountCore(TableContent, { ...contentProps, loading: true }, {
      slots: {
        loading: () => h('p', 'Tree loading'),
        error: ({ error }) => h('p', `Tree error: ${(error as Error).message}`),
      },
    })
    expect(view.text()).toContain('Tree loading')
    await view.setProps({ records: [], loading: false, error: { message: 'Tree failed' } })
    expect(view.text()).toContain('Tree error: Tree failed')
  })

  it('keeps ordinary cell content inside the owned disclosure and label structure', async () => {
    const view = mountCore(TableContent, contentProps, {
      slots: {
        'cell:name': ({ value }) => h('span', { class: 'custom-label' }, `Name: ${String(value)}`),
      },
    })
    await flush()

    const control = view.find<HTMLButtonElement>('button[aria-label="Expand Root"]')!
    expect(control.closest('.is-tree-table-cell')?.querySelector('.custom-label')?.textContent).toBe('Name: Root')
    expect(control.getAttribute('aria-expanded')).toBe('false')
  })
})
