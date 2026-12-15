import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { page } from 'vitest/browser'
import { h } from 'vue'
import { frame } from '../../inputs/__tests__/harness'
import { mountCore } from '../../core/__tests__/harness'
import { z } from 'zod'
import ListView from '../ListView.vue'
import TextInput from '../../inputs/TextInput.vue'
import type { ExportControls } from '../../../exports/contracts'
import type { ListFilterField } from '../contracts'
import toolbarStyles from '../../../test/tailwind.browser.css?inline'

function installStyles() {
  const style = document.createElement('style')
  style.textContent = toolbarStyles
  document.head.append(style)
  onTestFinished(() => style.remove())
}

describe('ListView collection presentation', () => {
  it('keeps wide actions from covering the first cell in narrow tables', async () => {
    installStyles()
    const { host } = mountCore(ListView, {
      table: {
        schema: z.object({ name: z.string(), status: z.string() }),
        columns: { name: {}, status: {} },
        data: [{ name: 'Administrator', status: 'Active' }],
      },
    }, {
      slots: { 'row-actions': () => h('button', { style: 'width: 210px' }, 'Manage account') },
    })
    host.style.width = '300px'
    host.style.setProperty('--md-sys-color-shadow', '#000')
    await frame()
    const row = host.querySelector('tbody tr')!
    const actions = row.lastElementChild!
    expect(actions.getBoundingClientRect().left).toBeGreaterThanOrEqual(row.firstElementChild!.getBoundingClientRect().right)
    const scroll = host.querySelector('table')!.parentElement!
    expect(getComputedStyle(scroll).boxShadow).not.toBe('none')
    scroll.scrollLeft = scroll.scrollWidth
    await frame()
    expect(actions.getBoundingClientRect().right).toBeLessThanOrEqual(scroll.getBoundingClientRect().right + 1)
    host.style.width = '700px'
    await frame()
    expect(getComputedStyle(actions).position).toBe('sticky')
  })

  it('aligns toolbar actions and inline filters at desktop and mobile widths', async () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight }
    onTestFinished(() => page.viewport(viewport.width, viewport.height))
    installStyles()
    const table: TableProps<Role, RoleQuery> = {
      namespace: 'browser-list-view-toolbar',
      schema: z.object({ name: z.string() }),
      columns: { name: { label: 'Name' } },
      data: [{ name: 'Administrator' }],
    }
    mountCore(ListView, {
      title: 'Roles',
      table,
      export: { formats: ['xlsx'] },
      filters: {
        schema: z.object({ status: z.string().optional(), owner: z.string().optional(), depot: z.string().optional() }),
        fields: {
          status: { label: 'Status', renderer: 'text' },
          owner: { label: 'Owner', renderer: 'text' },
          depot: { label: 'Depot', renderer: 'text' },
        },
        inlineKeys: ['status', 'owner'],
        queryKeys: ['status', 'owner', 'depot'],
        toDraft: () => ({}),
      },
    }, {
      slots: {
        'inline-filters': ({ field }: { field: (key: 'status' | 'owner') => ListFilterField<string> }) => [
          h(TextInput, { ...field('status').input, class: 'w-32' }),
          h(TextInput, { ...field('owner').input, class: 'w-32' }),
        ],
      },
    })

    for (const width of [1280, 390]) {
      await page.viewport(width, 720)
      const search = page.getByRole('search').element().getBoundingClientRect()
      expect(search.height).toBe(56)
      let right = search.right
      for (const name of ['Filter', 'Columns', 'Export']) {
        const button = (await page.getByRole('button', { name, exact: true }).findElement()).getBoundingClientRect()
        expect(button.left, `${name} at ${width}px`).toBeGreaterThanOrEqual(right)
        expect(button.y + button.height / 2, `${name} at ${width}px`).toBeCloseTo(search.y + search.height / 2)
        right = button.right
      }
      expect(right).toBeLessThanOrEqual(width)

      const status = (await page.getByRole('textbox', { name: 'Status' }).findElement()).getBoundingClientRect()
      const owner = (await page.getByRole('textbox', { name: 'Owner' }).findElement()).getBoundingClientRect()
      expect(owner.left).toBeGreaterThan(status.right)
      expect(owner.y + owner.height / 2).toBeCloseTo(status.y + status.height / 2)
      expect(owner.right).toBeLessThanOrEqual(width)
    }
  })

  it('previews a complete first page without another request and renders separate keyed totals', async () => {
    const load = vi.fn(async () => ({ data: [{ name: 'Administrator' }], meta: { page: 1, total: 1 } }))
    mountCore(ListView, {
      table: {
        schema: z.object({ name: z.string() }),
        columns: { name: { label: 'Name' } },
        load,
        footerRows: [{ key: 'total', cells: { name: { text: 'One role' } } }],
      },
      export: { formats: ['xlsx'], filename: 'roles.xlsx' },
    }, {
      slots: {
        'export-action': ({ exportControls }: { exportControls: ExportControls }) =>
          h('button', { onClick: exportControls.openPreview }, 'Review workbook'),
      },
      uiDefaults: { exportPreviewLabel: 'Workbook preview', exportXlsxLabel: 'Save workbook' },
    })

    await expect.element(page.getByRole('cell', { name: 'One role' })).toBeVisible()
    await page.getByRole('button', { name: 'Review workbook' }).click()
    await expect.element(page.getByRole('heading', { name: 'Workbook preview' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Save workbook' })).toBeEnabled()
    const frames = document.querySelectorAll<HTMLIFrameElement>('iframe[title="Workbook preview"]')
    expect(frames).toHaveLength(1)
    expect(frames[0].contentDocument?.body.textContent).toContain('Administrator')
    expect(load).toHaveBeenCalledOnce()

    const exportFrames: Node[] = []
    const observer = new MutationObserver(records => {
      for (const record of records) {
        exportFrames.push(...Array.from(record.addedNodes).filter(node => node instanceof HTMLIFrameElement))
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })
    let filename: string | undefined
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      filename = this.download
    })
    try {
      await page.getByRole('button', { name: 'Save workbook' }).click()
      await vi.waitFor(() => expect(filename).toBe('roles.xlsx'))
      expect(exportFrames).toHaveLength(0)
    } finally {
      download.mockRestore()
      observer.disconnect()
    }
  })
})
