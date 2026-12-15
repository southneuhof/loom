import { afterEach, describe, expect, it, vi } from 'vitest'
import { commands } from 'vitest/browser'
import { h, ref } from 'vue'
import { z } from 'zod'
import Table from '../Table.vue'
import { frame } from '../../inputs/__tests__/harness'
import { mountCore } from './harness'
import './browser.css'

declare module 'vitest/browser' {
  interface BrowserCommands {
    pointerAction(action: 'down' | 'move' | 'up' | 'reset', deltaX?: number, steps?: number): Promise<void>
  }
}

const namespaces = new Set<string>()

const columns = { name: { label: 'Name' }, status: { label: 'Status' } }
const data = Array.from({ length: 40 }, (_, index) => ({ name: `User ${index}`, status: 'open' }))

function mount(options: { namespace?: string; controlled?: boolean } = {}) {
  const namespace = options.namespace ?? `browser-table-${namespaces.size}`
  namespaces.add(namespace)
  const commits: Record<string, number>[] = []
  const sizing = ref<Record<string, number>>({})
  const { host, unmount } = mountCore({ render: () => h(Table, {
    namespace,
    schema: z.object(Object.fromEntries(Object.keys(columns).map((key) => [key, z.unknown()]))),
    columns,
    data,
    ...(options.controlled ? { columnSizing: sizing.value } : {}),
    'onUpdate:columnSizing': (next: Record<string, number>) => {
      commits.push(next)
      if (options.controlled) sizing.value = next
    },
  }) }, {})
  host.style.width = '700px'
  return { commits, host, namespace, unmount }
}

function headers(host: HTMLElement) {
  return [...host.querySelectorAll<HTMLElement>('thead th')]
}

function columnSizesKey(namespace: string) {
  return `is-framework:${namespace}:table:column-sizes`
}

afterEach(async () => {
  await commands.pointerAction('reset')
  namespaces.forEach((namespace) => localStorage.removeItem(columnSizesKey(namespace)))
  namespaces.clear()
})

describe('Table browser interactions', () => {
  it('aligns a keyed footer with the same cells as a draggable row', async () => {
    const { host } = mountCore(Table, {
      schema: z.object({ name: z.string(), status: z.string() }),
      columns: { name: { label: 'Name' }, status: { label: 'Status', align: 'end' } },
      data: [{ name: 'First', status: 'open' }],
      reorderable: true,
      rowKey: 'name',
      footerRows: [{ key: 'total', cells: { status: { text: 'One open' }, name: { text: 'Total' } } }],
    }, {
      slots: {
        'row-prefix': () => h('span', 'Select'),
        'row-actions': () => h('button', 'Open'),
      },
    })
    const row = await vi.waitUntil(() => host.querySelector<HTMLTableRowElement>('tbody tr[data-draggable]'), { timeout: 5000 })
    const footer = host.querySelector<HTMLTableRowElement>('tfoot tr')
    expect(Array.from(row.cells, (cell) => cell.textContent)).toEqual(['Select', 'First', 'open', 'Open'])
    expect(Array.from(footer?.cells ?? [], (cell) => cell.textContent)).toEqual(['', 'Total', 'One open', ''])
    expect(footer?.cells[2].getBoundingClientRect().left).toBe(row.cells[2].getBoundingClientRect().left)
    expect(footer?.cells[2].style.textAlign).toBe('end')
  })

  it('resizes an auto-sized column from its rendered width and commits once on mouseup', async () => {
    const { host, commits } = mount({ controlled: true })
    await frame(1)
    const [first] = headers(host)
    const start = first!.getBoundingClientRect().width
    expect(start).toBeGreaterThan(230)

    await commands.pointerAction('down')
    await commands.pointerAction('move', 80)
    await frame(1)
    const liveWidth = first!.getBoundingClientRect().width
    expect(liveWidth).toBeGreaterThan(start)
    expect(commits).toHaveLength(0)
    await commands.pointerAction('up', 80)
    expect(commits).toHaveLength(1)
    expect(commits[0]?.name).toBeCloseTo(start + 80, 0)
    expect(Object.keys(commits[0] ?? {})).toEqual(['name'])
  })

  it('restores a resized column after remount', async () => {
    const { host, namespace, unmount } = mount()
    await frame(1)
    const initialWidth = headers(host)[0]!.getBoundingClientRect().width
    await commands.pointerAction('down')
    await commands.pointerAction('move', 80)
    await frame(1)
    await commands.pointerAction('up', 80)
    await frame(1)
    const completedWidth = headers(host)[0]!.getBoundingClientRect().width
    expect(completedWidth).toBeGreaterThan(initialWidth)

    unmount()
    const remounted = mount({ namespace })
    await frame(1)
    expect(headers(remounted.host)[0]!.getBoundingClientRect().width).toBeCloseTo(completedWidth, 0)
  })
})
