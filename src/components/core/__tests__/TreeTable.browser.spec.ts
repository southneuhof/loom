import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h } from 'vue'
import { z } from 'zod'
import TreeTable from '../TreeTable.vue'
import { frame } from '../../inputs/__tests__/harness'
import { mountCore } from './harness'
import type { TreeRowScope } from '../contracts'
import './browser.css'

type TreeRecord = { id: string; name: string; children: TreeRecord[] }

const columns = { name: { label: 'Name' } }
const data: TreeRecord[] = [
  {
    id: 'root',
    name: 'Root',
    children: [{ id: 'branch', name: 'Branch', children: [{ id: 'leaf', name: 'Leaf', children: [] }] }],
  },
]

function mount(withFooter = false) {
  const rowClick = vi.fn()
  const { host } = mountCore(TreeTable, {
    schema: z.object({ id: z.string(), name: z.string(), children: z.array(z.unknown()) }),
    columns,
    data,
    rowKey: 'id',
    children: (record: TreeRecord) => record.children,
    treeColumn: 'name',
    pagination: false,
    subtreeFooterRows: withFooter ? ({ record, tree }: TreeRowScope<TreeRecord>) => tree.expanded
      ? [{
          key: 'subtotal',
          cells: { name: { render: () => h('table', [
            h('tbody', [h('tr', [h('td', [
              h('button', { type: 'button', onClick: tree.toggleExpanded }, `Close ${record.name} subtotal`),
            ])])]),
          ]) } },
        }]
      : [] : undefined,
    'onRow-click': rowClick,
  }, {
    slots: {
      'row-actions': ({ record }) => h('button', { type: 'button', class: 'row-action' }, `Open ${(record as TreeRecord).name}`),
    },
  })
  return { host, rowClick }
}

describe('TreeTable browser interactions', () => {
  it('restores focus when a keyboard action removes a footer with a nested table', async () => {
    const { host, rowClick } = mount(true)
    await frame(1)
    const disclosure = host.querySelector<HTMLButtonElement>('button[aria-label="Expand Root"]')!
    disclosure.click()
    await frame(1)

    const subtotal = [...host.querySelectorAll<HTMLButtonElement>('tbody button')].find((button) => button.textContent === 'Close Root subtotal')!
    subtotal.focus()
    await userEvent.keyboard('{Enter}')
    await frame(1)

    expect(subtotal.isConnected).toBe(false)
    expect(document.activeElement).toBe(disclosure)
    expect(disclosure.getAttribute('aria-expanded')).toBe('false')
    expect(rowClick).not.toHaveBeenCalled()
  })

  it('uses native Enter and Space disclosures and keeps actions inert', async () => {
    const { host, rowClick } = mount()
    await frame(1)

    expect(host.querySelectorAll('tbody tr')).toHaveLength(1)
    const rootButton = host.querySelector<HTMLButtonElement>('button[aria-label="Expand Root"]')!
    rootButton.focus()
    await userEvent.keyboard('{Enter}')
    await frame(1)
    expect(host.querySelectorAll('tbody tr')).toHaveLength(2)
    expect(rootButton.getAttribute('aria-expanded')).toBe('true')

    const branchButton = host.querySelector<HTMLButtonElement>('button[aria-label="Expand Branch"]')!
    branchButton.focus()
    await userEvent.keyboard(' ')
    await frame(1)
    expect(host.querySelectorAll('tbody tr')).toHaveLength(3)
    expect(rowClick).not.toHaveBeenCalled()

    host.querySelector<HTMLButtonElement>('button.row-action')!.click()
    expect(rowClick).not.toHaveBeenCalled()

    host.querySelector<HTMLElement>('tr[data-tree-key="leaf"] td')!.click()
    expect(rowClick).toHaveBeenCalledTimes(1)
    expect(rowClick).toHaveBeenCalledWith(data[0]!.children[0]!.children[0], 2)

    host.querySelector<HTMLButtonElement>('button[aria-label="Collapse Root"]')!.focus()
    await userEvent.keyboard('{Enter}')
    await frame(1)
    expect(host.querySelectorAll('tbody tr')).toHaveLength(1)
    expect(rowClick).toHaveBeenCalledTimes(1)
  })
})
