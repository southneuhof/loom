import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { z } from 'zod'
import TreeTable from '../TreeTable.vue'
import type { TreeRowScope } from '../contracts'
import { flush, mountCore } from './harness'

type TreeRecord = {
  id: string | number
  name: string
  status: string
  children: TreeRecord[]
}

const columns = {
  name: { label: 'Name' },
  status: { label: 'Status' },
}

const schema = z.object({
  id: z.union([z.string(), z.number()]),
  name: z.string(),
  status: z.string(),
  children: z.array(z.unknown()),
})

function makeTree() {
  const grandchild: TreeRecord = { id: 'grandchild', name: 'Grandchild', status: 'deep', children: [] }
  const childA: TreeRecord = { id: 'child-a', name: 'Child A', status: 'open', children: [grandchild] }
  const childB: TreeRecord = { id: 'child-b', name: 'Child B', status: 'closed', children: [] }
  const rootA: TreeRecord = { id: 'root-a', name: 'Root A', status: 'open', children: [childA, childB] }
  const rootB: TreeRecord = { id: 'root-b', name: 'Root B', status: 'open', children: [] }
  return { roots: [rootA, rootB], rootA, childA, childB, grandchild, rootB }
}

function treeProps(overrides: Record<string, unknown> = {}) {
  return {
    schema,
    columns,
    rowKey: 'id',
    treeColumn: 'name',
    pagination: false,
    children: (record: TreeRecord) => record.children,
    ...overrides,
  }
}

function visibleNames(view: ReturnType<typeof mountCore>) {
  return view.all('tbody tr .is-tree-table-label').map((element) => element.textContent?.trim())
}

describe('TreeTable ownership and presentation', () => {
  it('places nested keyed footers after each visible subtree', async () => {
    const view = mountCore(TreeTable, treeProps({
      data: makeTree().roots,
      defaultExpandedKeys: ['root-a', 'child-a'],
      subtreeFooterRows: ({ record, tree }: TreeRowScope<TreeRecord>) => tree.expanded
        ? [{ key: 'total', cells: { status: { text: `Total ${record.name}` } } }]
        : [],
    }))
    await flush()

    expect(view.all('tbody tr').map((row) => row.getAttribute('data-tree-key') ?? row.textContent)).toEqual([
      'root-a', 'child-a', 'grandchild', 'Total Child A', 'child-b', 'Total Root A', 'root-b',
    ])
  })

  it('starts collapsed, traverses arbitrary depth in sibling order, and supplies original records in all row slots', async () => {
    const tree = makeTree()
    const cell = vi.fn(({ value }) => h('strong', `custom:${value}`))
    const prefix = vi.fn(({ tree }) => h('span', String(tree.depth)))
    const action = vi.fn(({ record }) => h('button', { class: 'row-action', type: 'button' }, record.name))
    const rowClick = vi.fn()
    const view = mountCore(TreeTable, treeProps({ data: tree.roots, 'onRow-click': rowClick }), {
      slots: {
        'cell:name': cell,
        'cell:status': ({ value }) => h('span', `status:${value}`),
        'row-prefix': prefix,
        'row-actions': action,
      },
    })
    await flush()

    expect(visibleNames(view)).toEqual(['custom:Root A', 'custom:Root B'])
    expect(view.all('tbody tr')).toHaveLength(2)
    expect(view.find('.is-tree-table-label')?.parentElement?.querySelector('button[aria-expanded="false"]')).not.toBeNull()
    expect(view.all('.is-tree-table-disclosure-spacer')).toHaveLength(1)
    expect(cell.mock.calls[0][0].record).toBe(tree.rootA)
    expect(cell.mock.calls[0][0].tree).toMatchObject({ key: 'root-a', depth: 0, parentKey: null, hasChildren: true, expanded: false })
    expect(prefix.mock.calls[0][0].record).toBe(tree.rootA)
    expect(action.mock.calls[1][0].record).toBe(tree.rootB)
    expect(action.mock.calls[0][0].tree.key).toBe('root-a')
    expect(view.text()).toContain('status:open')

    const rootDisclosure = view.find<HTMLButtonElement>('button[aria-label="Expand Root A"]')!
    rootDisclosure.click()
    await flush()
    expect(rowClick).not.toHaveBeenCalled()
    expect(visibleNames(view)).toEqual(['custom:Root A', 'custom:Child A', 'custom:Child B', 'custom:Root B'])
    expect(cell.mock.calls.find(([scope]) => scope.record.id === 'child-a')?.[0].tree).toMatchObject({
      key: 'child-a',
      depth: 1,
      parentKey: 'root-a',
      hasChildren: true,
      expanded: false,
    })
    view.find<HTMLButtonElement>('button[aria-label="Expand Child A"]')!.click()
    await flush()
    expect(visibleNames(view)).toEqual(['custom:Root A', 'custom:Child A', 'custom:Grandchild', 'custom:Child B', 'custom:Root B'])
    expect(cell.mock.calls.find(([scope]) => scope.record.id === 'grandchild')?.[0].record).toBe(tree.grandchild)

    view.find<HTMLButtonElement>('.row-action')!.click()
    expect(rowClick).not.toHaveBeenCalled()
    view.find('tbody tr:last-child')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(rowClick).toHaveBeenCalledWith(tree.rootB, 4)
  })

  it('keeps controlled arrays untouched and waits for the parent to accept emitted keys', async () => {
    const tree = makeTree()
    const supplied = ['root-a']
    const updates = vi.fn()
    const view = mountCore(TreeTable, treeProps({
      data: tree.roots, expandedKeys: supplied, 'onUpdate:expandedKeys': updates,
    }))
    await flush()
    expect(view.all('tbody tr')).toHaveLength(4)

    view.find<HTMLButtonElement>('button[aria-label="Collapse Root A"]')!.click()
    await flush()
    expect(updates.mock.calls).toEqual([[[]]])
    expect(supplied).toEqual(['root-a'])
    expect(view.all('tbody tr')).toHaveLength(4)

    await view.setProps({ expandedKeys: updates.mock.calls[0][0] })
    expect(view.all('tbody tr')).toHaveLength(2)
  })

  it('counts server-paged roots in the summary while expanding complete subtrees', async () => {
    const tree = makeTree()
    const view = mountCore(
      TreeTable,
      treeProps({
        data: [tree.rootA],
        pagination: 'always',
        meta: { total: 3, pageSize: 1, totalPage: 3 },
        defaultExpandedKeys: ['root-a'],
      })
    )
    await flush()
    expect(view.all('tbody tr')).toHaveLength(3)
    expect(view.text()).toContain('Showing data 1–1 out of 3')
  })

  it('emits server sort query changes without reordering loaded siblings', async () => {
    const ordered: TreeRecord[] = [
      { id: 'z', name: 'Zebra', status: '', children: [] },
      { id: 'a', name: 'Alpha', status: '', children: [] },
    ]
    const updateQuery = vi.fn()
    const view = mountCore(
      TreeTable,
      treeProps({
        columns: { name: { label: 'Name', sortable: true } },
        data: ordered,
        'onUpdate:query': updateQuery,
      })
    )
    await flush()
    view.all('thead th button')[0]!.click()
    await flush()
    expect(updateQuery).toHaveBeenCalledWith(expect.objectContaining({ sort: 'name', order: 'asc' }))
    expect(visibleNames(view)).toEqual(['Zebra', 'Alpha'])
  })

  it('validates loader queries through querySchema before calling the loader', async () => {
    const load = vi.fn(async () => ({ data: makeTree().roots }))
    const view = mountCore(
      TreeTable,
      treeProps({
        load,
        querySchema: z.object({ page: z.number(), pageSize: z.number(), search: z.string().optional() }),
      }),
      { slots: { error: ({ error }) => h('p', `Query error: ${(error as Error).message}`) } }
    )
    await flush(12)
    expect(load).toHaveBeenCalledTimes(1)

    view.exposed().updateQuery({ search: 42 })
    await flush(12)
    expect(load).toHaveBeenCalledTimes(1)
    expect(view.text()).toContain('Collection query does not match querySchema at "search"')
  })
})
