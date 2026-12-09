import { createApp, defineComponent, h, nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import type { AssetValue } from '../../assets/contracts'
import { FrameworkPlugin } from '../../adapters/plugin'
import type { CollectionResult } from '../../contracts'
import AssetPicker from '../AssetPicker.vue'
import type { FileManagerPluginOptions, ManagedAsset } from '../contracts'
import { FileManagerPlugin } from '../plugin'
import { useFileManager, useOptionalFileManager } from '../provider'

const options: FileManagerPluginOptions = {
  root: 'opaque-root',
  operations: { list: async () => ({ data: [] }) },
  values: {
    fromModel: async () => undefined,
    toModel: async (asset: ManagedAsset): Promise<AssetValue> => ({
      kind: 'file',
      id: asset.id,
      url: asset.previewUrl ?? 'https://assets.test/file',
      name: asset.name,
    }),
  },
}

describe('FileManagerPlugin', () => {
  it('requires FrameworkPlugin first', () => {
    const app = createApp(defineComponent(() => () => h('div')))
    expect(() => app.use(FileManagerPlugin, options)).toThrow('Install FrameworkPlugin before FileManagerPlugin')
  })

  it('provides app-scoped configuration', () => {
    let provider: ReturnType<typeof useFileManager> | undefined
    const App = defineComponent({ setup() { provider = useFileManager(); return () => h('div') } })
    const app = createApp(App)
    app.use(FrameworkPlugin, {})
    app.use(FileManagerPlugin, options)
    app.mount(document.createElement('div'))
    expect(provider?.root).toBe('opaque-root')
    app.unmount()
  })

  it('supports absence through optional injection', () => {
    let provider: ReturnType<typeof useOptionalFileManager>
    const App = defineComponent({ setup() { provider = useOptionalFileManager(); return () => h('div') } })
    const app = createApp(App).use(FrameworkPlugin, {})
    app.mount(document.createElement('div'))
    expect(provider).toBeUndefined()
    app.unmount()
  })

  it('retries the failed folder with the configured retry label', async () => {
    let attempts = 0
    const app = createApp(AssetPicker)
      .use(FrameworkPlugin, { uiDefaults: { retryLabel: 'Reload folder' } })
      .use(FileManagerPlugin, {
        ...options,
        operations: {
          list({ parentId }) {
            if (parentId === options.root) return { data: [{ id: 'reports', kind: 'folder', name: 'Reports' }] }
            if (parentId !== 'reports') throw new Error('Unexpected folder')
            if (++attempts === 1) throw new Error('Folder unavailable')
            return { data: [{ id: 'report', kind: 'file', name: 'Report.pdf' }] }
          },
        },
      })
    const host = document.createElement('div')
    app.mount(host)
    try {
      const button = (name: string) => [...host.querySelectorAll('button')].find((item) => item.textContent?.trim() === name)
      await vi.waitFor(() => expect(button('Reports')).toBeDefined())
      button('Reports')?.click()
      await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain('Folder unavailable'))
      button('Reload folder')?.click()
      await vi.waitFor(() => expect(button('Report.pdf')).toBeDefined())
    } finally {
      app.unmount()
    }
  })

  it('keeps the selected folder visible when a previous request finishes late', async () => {
    const folders: ManagedAsset[] = [
      { id: 'first', kind: 'folder', name: 'First folder' },
      { id: 'second', kind: 'folder', name: 'Second folder' },
    ]
    const requests = new Map<string, {
      signal?: AbortSignal
      complete: (result: CollectionResult<ManagedAsset>) => void
    }>()
    const app = createApp(AssetPicker).use(FrameworkPlugin).use(FileManagerPlugin, {
      ...options,
      operations: {
        list({ parentId, signal }) {
          if (parentId === options.root) return { data: folders }
          if (parentId === null) throw new Error('Expected a folder ID')
          return new Promise((complete) => requests.set(parentId, { signal, complete }))
        },
      },
    })
    const host = document.createElement('div')
    app.mount(host)

    function folderButton(name: string) {
      const button = [...host.querySelectorAll('button')].find((item) => item.textContent?.trim() === name)
      if (!button) throw new Error(`Missing folder "${name}"`)
      return button
    }

    try {
      const [firstFolder, secondFolder] = await vi.waitFor(() => [folderButton('First folder'), folderButton('Second folder')])
      firstFolder.click()
      secondFolder.click()
      const first = requests.get('first')
      const second = requests.get('second')
      if (!first || !second) throw new Error('Expected both folder requests')
      expect(first.signal?.aborted).toBe(true)
      second.complete({ data: [{ id: 'report', kind: 'file', name: 'Report.pdf' }] })
      await vi.waitFor(() => expect(host.textContent).toContain('Report.pdf'))

      first.complete({ data: [{ id: 'old', kind: 'file', name: 'Old.pdf' }] })
      await Promise.resolve()
      await nextTick()
      expect(host.textContent).toContain('Report.pdf')
      expect(host.textContent).not.toContain('Old.pdf')
    } finally {
      app.unmount()
    }
  })
})
