import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, ref, type App, type Component } from 'vue'
import { z } from 'zod'
import { FrameworkPlugin } from '../../../adapters/plugin'
import type { AssetValue } from '../../../assets/contracts'
import { FileManagerPlugin, type FileManagerPluginOptions, type ManagedAsset } from '../../../file-manager'
import { createFrameworkQueryClient } from '../../../query/client'
import FileManagerInput from '../../composites/form-inputs/FileManager/FileManagerInput.vue'
import Form from '../../core/Form.vue'
import { flush } from '../../core/__tests__/harness'
import FileInput from '../FileInput.vue'
import ImageInput from '../ImageInput.vue'
import { testAssetAdapter } from './harness'

const report: AssetValue = {
  kind: 'file', id: 'uploads/report.pdf', url: 'https://files.test/report.pdf', name: 'report.pdf', mimeType: 'application/pdf',
}
const photo: AssetValue = {
  kind: 'file', id: 'uploads/photo.png', url: 'https://files.test/photo.png', name: 'photo.png', mimeType: 'image/png',
}
const avatar: AssetValue = {
  kind: 'file', id: 'uploads/avatar.png', url: 'https://files.test/avatar.png', name: 'avatar.png', mimeType: 'image/png',
}
const files = [report, photo, avatar]
const managed: ManagedAsset[] = files.map(({ id, name, mimeType, url }) => ({ kind: 'file', id, name, mimeType, previewUrl: url }))
const apps: App[] = []

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
  document.body.innerHTML = ''
})

function mountPicker(component: Component, options: {
  model?: AssetValue | AssetValue[]
  fromModel?: FileManagerPluginOptions['values']['fromModel']
  toModel?: FileManagerPluginOptions['values']['toModel']
} = {}) {
  const host = document.createElement('div')
  document.body.append(host)
  const disabled = ref(false)
  const model = ref<AssetValue | AssetValue[] | null>(options.model ?? null)
  const update = vi.fn((value: AssetValue | AssetValue[] | null) => { model.value = value })
  const app = createApp({
    render: () => h(component, { modelValue: model.value, multi: Array.isArray(options.model), disabled: disabled.value, 'onUpdate:modelValue': update }),
  })
  app.use(FrameworkPlugin, {
    adapters: { assets: {
      ...testAssetAdapter,
      read(value) {
        const asset = testAssetAdapter.read(value)
        return files.find((file) => file.id === asset?.id) ?? null
      },
    } },
    queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
  })
  const manager: FileManagerPluginOptions = {
    root: 'uploads/',
    operations: { list: async () => ({ data: managed }) },
    values: {
      fromModel: options.fromModel ?? ((value) => managed.find((asset) => asset.id === value.id)),
      toModel: options.toModel ?? (() => report),
    },
  }
  app.use(FileManagerPlugin, manager)
  app.mount(host)
  apps.push(app)
  return { host, model, update, disabled }
}

function button(label: string) {
  return [...document.body.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.includes(label))
}

async function choose(component: Component, file: AssetValue) {
  if (component === FileInput || component === ImageInput) {
    const trigger = component === FileInput ? button('Choose file source') : document.querySelector('[aria-label="Choose image source"]')
    trigger!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
    await flush()
    const items = document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')
    const picker = [...items].find((item) => item.textContent?.includes('Choose from file manager'))
    picker!.click()
  } else button('Choose file')!.click()
  await vi.waitFor(() => expect(button(file.name)).toBeDefined())
  button(file.name)!.click()
  await flush()
}

describe('FileManager asset selection', () => {
  it('reports a model rejected by the asset adapter', async () => {
    const { host } = mountPicker(FileManagerInput, { model: { ...report, id: 'uploads/missing.pdf' } })
    await flush()
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Invalid asset value.')
    expect(button('Choose file')).toBeDefined()
  })

  it('reports a failed lookup for an existing selection', async () => {
    const { host } = mountPicker(FileManagerInput, {
      model: report,
      fromModel: async () => { throw new Error('Asset lookup failed.') },
    })
    await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toBe('Asset lookup failed.'))
    expect(button('Choose file')).toBeDefined()
  })

  it.each([FileInput, FileManagerInput])('commits the canonical asset instead of the picker label', async (component) => {
    const { host, model } = mountPicker(component, { toModel: () => ({ ...report, name: 'Picker label.pdf' }) })
    await choose(component, report)
    expect(model.value).toEqual(report)
    expect(host.textContent).toContain(report.name)
  })

  it('keeps the picker open after a conversion error', async () => {
    const { host, update } = mountPicker(FileManagerInput, {
      toModel: async () => { throw new Error('Could not convert the asset.') },
    })
    await choose(FileManagerInput, report)
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Could not convert the asset.')
    expect(update).not.toHaveBeenCalled()
  })

  it('blocks form submission until conversion finishes', async () => {
    const conversion = Promise.withResolvers<AssetValue>()
    const submit = vi.fn()
    const { host } = mountPicker({
      render: () => h(Form, {
        schema: z.strictObject({ attachment: z.custom<AssetValue>() }),
        fields: { attachment: { renderer: FileManagerInput } },
        submit,
      }),
    }, { toModel: () => conversion.promise })
    await choose(FileManagerInput, report)
    const send = () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    send()
    await flush()
    expect(submit).not.toHaveBeenCalled()
    conversion.resolve(report)
    await vi.waitFor(() => expect(host.querySelector('form')?.textContent).toContain(report.name))
    send()
    await vi.waitFor(() => expect(submit).toHaveBeenCalledWith({ attachment: report }, expect.any(Object)))
  })

  it.each([FileManagerInput, FileInput])('rejects a pending selection after disable', async (component) => {
    const conversion = Promise.withResolvers<AssetValue>()
    const toModel = vi.fn(() => conversion.promise)
    const { disabled, update } = mountPicker(component, { toModel })
    await choose(component, report)
    expect(toModel).toHaveBeenCalledOnce()
    disabled.value = true
    await flush()
    conversion.resolve(report)
    await flush()
    expect(update).not.toHaveBeenCalled()
  })

  it.each([
    { component: FileInput, file: report, replacement: photo },
    { component: ImageInput, file: photo, replacement: avatar },
    { component: FileManagerInput, file: report, replacement: photo },
  ])('preserves a parent replacement when $file.name resolves late', async ({ component, file, replacement }) => {
    const conversion = Promise.withResolvers<AssetValue>()
    const toModel = vi.fn(() => conversion.promise)
    const { model, update } = mountPicker(component, { model: [], toModel })
    await choose(component, file)
    expect(toModel).toHaveBeenCalledWith(expect.objectContaining({ id: file.id }))
    model.value = [replacement]
    await flush()
    conversion.resolve(file)
    await flush()
    expect(update).not.toHaveBeenCalled()
  })
})
