import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { AssetAdapter, AssetValue } from '../../../assets/contracts'
import type { UploadContext } from '../../../contracts/upload'
import Form from '../../core/Form.vue'
import { flush, mountCore } from '../../core/__tests__/harness'
import FileInput from '../FileInput.vue'
import { asset, dropFile, mountInput, selectFiles, testAssetAdapter } from './harness'

const pdf = (name = 'first.pdf') => new File(['receipt'], name, { type: 'application/pdf' })
const text = (name = 'source.txt') => new File(['content'], name, { type: 'text/plain' })
const first = asset('first.pdf')
const second = asset('second.pdf')
const cards = (host: HTMLElement) => [...host.querySelectorAll('[role="group"]')]
const adapters = (upload: AssetAdapter['upload']) => ({ assets: { ...testAssetAdapter, upload } })

function local(model: File | File[] | null, transform: (file: File) => File | Promise<File>) {
  return mountInput(FileInput, {
    model, props: { mode: 'file', multi: Array.isArray(model), accept: ['.txt'], limit: 3, transform },
    framework: false,
  })
}

function pendingUploads() {
  const requests: Array<ReturnType<typeof Promise.withResolvers<AssetValue>> & UploadContext> = []
  const upload = vi.fn((_file: Blob, context: UploadContext) => {
    const request = { ...Promise.withResolvers<AssetValue>(), ...context }
    requests.push(request)
    return request.promise
  })
  return { requests, upload }
}

function multiUpload() {
  const { requests, upload } = pendingUploads()
  const view = mountInput<AssetValue[]>(FileInput, { model: [], props: { multi: true }, adapters: adapters(upload) })
  return { view, requests }
}

async function uploadForm(...files: File[]) {
  const { requests, upload } = pendingUploads()
  const submit = vi.fn(async () => undefined)
  const view = mountCore(Form, {
    schema: z.object({ files: z.array(z.custom<AssetValue>()) }),
    fields: { files: { label: 'Files', renderer: 'file', props: { multi: true } } },
    initialData: { files: [] }, submit,
  }, { adapters: adapters(upload) })
  const form = view.exposed() as { inputPending: boolean; submit: () => Promise<void>; reset: () => void }
  await flush()
  selectFiles(view.host, ...files)
  await flush()
  expect(form.inputPending).toBe(true)
  return { view, form, submit, requests }
}

function removeButton(host: HTMLElement, label = 'Remove') {
  return [...host.querySelectorAll('button')].find(button => button.textContent?.trim() === label)!
}

async function cancel(host: HTMLElement) {
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  host.querySelector<HTMLButtonElement>('[aria-label="Remove pending upload"]')!.click()
  await flush()
}

describe('FileInput local mode', () => {
  it('transforms the same file twice without an adapter and resets the native input', async () => {
    const source = text()
    const transformed = text('normalized.txt')
    const transform = vi.fn(async (file: File, { signal }: { signal: AbortSignal }) => {
      expect(signal.aborted).toBe(false)
      expect(file).toBe(source)
      return transformed
    })
    const view = mountInput(FileInput, { model: null, framework: false, props: { mode: 'file', transform } })
    const input = view.find<HTMLInputElement>('input[type=file]')
    for (let attempt = 1; attempt <= 2; attempt++) {
      Object.defineProperty(input, 'value', { configurable: true, writable: true, value: source.name })
      selectFiles(view.host, source)
      expect(input.value).toBe('')
      await view.flush()
      expect(transform).toHaveBeenCalledTimes(attempt)
      expect(view.model.value).toBe(transformed)
      expect(view.host.textContent).toContain('normalized.txt')
    }
  })

  it('validates before and after transformation and keeps the previous value', async () => {
    const current = text('current.txt')
    const transform = vi.fn(async () => pdf())
    const view = local(current, transform)
    selectFiles(view.host, pdf())
    await view.flush()
    expect(transform).not.toHaveBeenCalled()
    expect(view.model.value).toBe(current)
    selectFiles(view.host, text())
    await view.flush()
    expect(transform).toHaveBeenCalledOnce()
    expect(view.model.value).toBe(current)
    expect(view.host.textContent).toContain(current.name)
    expect(view.host.textContent).toContain('not accepted')
  })

  it.each([
    { batch: [text(), pdf()], error: 'not accepted' },
    { batch: [text(), text('two.txt'), text('three.txt')], error: 'no more than 3 files' },
  ])('rejects the entire batch for $error', async ({ batch, error }) => {
    const current = [text('current.txt')]
    const transform = vi.fn((file: File) => file)
    const view = local(current, transform)
    selectFiles(view.host, ...batch)
    await view.flush()
    expect(view.model.value).toEqual(current)
    expect(transform).not.toHaveBeenCalled()
    expect(view.host.textContent).toContain(error)
  })
})

describe('FileInput uploads', () => {
  it('sends transformed content to the default upload and commits the canonical result', async () => {
    const transformed = pdf('normalized.pdf')
    const upload = vi.fn(async (_file: Blob) => first)
    const view = mountInput(FileInput, { model: null, props: { transform: () => transformed }, adapters: adapters(upload) })
    selectFiles(view.host, pdf())
    await view.flush()
    expect(upload).toHaveBeenCalledOnce()
    expect(upload.mock.calls[0][0]).toBe(transformed)
    expect(view.model.value).toEqual(first)
  })

  it('displays progress for an override and blocks another single-file selection', async () => {
    const { requests, upload } = pendingUploads()
    const fallback = vi.fn(async () => second)
    const view = mountInput(FileInput, {
      model: null, props: { upload, destination: 'receipts' }, adapters: adapters(fallback),
    })
    const input = view.find<HTMLInputElement>('input[type=file]')
    const source = pdf()
    selectFiles(view.host, source)
    selectFiles(view.host, pdf(second.name))
    await view.flush()
    expect(upload).toHaveBeenCalledOnce()
    expect(upload.mock.calls[0][0]).toBe(source)
    expect(requests[0].destination).toBe('receipts')
    expect(requests[0].signal?.aborted).toBe(false)
    expect(fallback).not.toHaveBeenCalled()
    expect(input.disabled).toBe(true)
    expect(view.model.value).toBeNull()
    expect(cards(view.host)).toHaveLength(1)
    expect(cards(view.host)[0].textContent).toContain(first.name)
    expect(view.find('[role=status]').textContent).toContain('Uploading')
    requests[0].onProgress!({ loaded: 25, total: 100 })
    await view.flush()
    expect(view.find('[role=status]').textContent).toContain('25%')
    requests[0].resolve(first)
    await view.flush()
    expect(cards(view.host)).toHaveLength(0)
    expect(view.host.textContent).toContain('Download')
    expect(view.model.value).toEqual(first)
    expect(view.find('input[type=file]')).toBe(input)
  })

  it.each(['upload', 'transform'])('aborts a pending %s on removal and ignores its late result', async stage => {
    const work = Promise.withResolvers<AssetValue | File>()
    const run = vi.fn((_file: File, { signal }: { signal: AbortSignal }) => work.promise)
    const props = stage === 'transform' ? { mode: 'file', transform: run } : { upload: run }
    const view = mountInput(FileInput, { model: null, props, framework: stage === 'upload' })
    selectFiles(view.host, pdf())
    await view.flush()
    if (stage === 'transform') expect(view.find('[role=status]').textContent).toContain('Processing')
    const { signal } = run.mock.calls[0][1]
    expect(signal.aborted).toBe(false)
    await cancel(view.host)
    expect(signal.aborted).toBe(true)
    work.resolve(stage === 'transform' ? pdf('late.pdf') : asset('late.pdf'))
    await view.flush()
    expect(view.model.value).toBeNull()
    expect(view.host.textContent).not.toContain('late.pdf')
  })

  it('rejects an unreadable custom upload result', async () => {
    const view = mountInput(FileInput, { model: null, props: { upload: async () => 'untyped response' } })
    selectFiles(view.host, pdf())
    await view.flush()
    expect(view.model.value).toBeNull()
    expect(view.host.textContent).toContain('invalid asset')
  })

  it('uses refreshed metadata after an external reorder', async () => {
    const view = mountInput(FileInput, { model: [first, second], props: { multi: true } })
    const links = () => [...view.host.querySelectorAll('a')].map(link => link.href)
    view.model.value = [second, first]
    await view.flush()
    expect(links()).toEqual([second.url, first.url])
    const refreshed = { ...first, size: 2, mimeType: 'application/pdf' }
    view.model.value = [second, refreshed]
    await view.flush()
    removeButton(view.host).click()
    await view.flush()
    expect(view.model.value).toEqual([refreshed])
    expect(links()).toEqual([first.url])
  })

  it.each([false, true])('clears a selected file (multi=%s)', async multi => {
    const view = mountInput(FileInput, { model: multi ? [first] : first, props: { multi } })
    expect(view.host.textContent?.includes('Choose file source')).toBe(multi)
    removeButton(view.host).click()
    await view.flush()
    expect(view.model.value).toEqual(multi ? [] : null)
    expect(view.host.textContent).toContain('Choose file source')
  })

  it('keeps progress and model ordering independent of completion order', async () => {
    const { view, requests } = multiUpload()
    selectFiles(view.host, pdf(), pdf(second.name))
    await view.flush()
    requests[0].onProgress!({ loaded: 10, total: 100 })
    requests[1].onProgress!({ loaded: 80, total: 100 })
    await view.flush()
    expect(cards(view.host).map(card => card.textContent)).toEqual([
      expect.stringMatching(/first\.pdf.*10%/), expect.stringMatching(/second\.pdf.*80%/),
    ])
    requests[1].resolve(second)
    await view.flush()
    expect(view.host.textContent).toContain(first.name)
    expect(view.host.textContent).toContain(second.name)
    expect(view.model.value).toEqual([second])
    requests[0].resolve(first)
    await view.flush()
    expect(view.model.value).toEqual([first, second])
  })

  it('blocks disabled picker and drop handlers', async () => {
    const { upload } = pendingUploads()
    const view = mountInput(FileInput, { model: null, props: { disabled: true }, adapters: adapters(upload) })
    selectFiles(view.host, pdf())
    dropFile(view.find('.outline-dashed'), pdf())
    await view.flush()
    expect(upload).not.toHaveBeenCalled()
    expect(view.model.value).toBeNull()
    expect(cards(view.host)).toHaveLength(0)
  })

  it('completes a prior upload after disable and ignores a removed pending row', async () => {
    const { view, requests } = multiUpload()
    selectFiles(view.host, pdf())
    await view.flush()
    view.setProps({ disabled: true })
    await view.flush()
    requests[0].resolve(first)
    await view.flush()
    expect(view.model.value).toEqual([first])
    view.setProps({ disabled: false })
    await view.flush()
    selectFiles(view.host, pdf(second.name))
    await view.flush()
    await cancel(view.host)
    requests[1].resolve(second)
    await view.flush()
    expect(view.model.value).toEqual([first])
    expect(view.host.textContent).not.toContain(second.name)
  })

  it.each(['reject', 'replace'])('discards the pending row on %s', async change => {
    const { view, requests } = multiUpload()
    selectFiles(view.host, pdf())
    await view.flush()
    if (change === 'replace') {
      view.model.value = [second]
      await view.flush()
      requests[0].resolve(first)
    } else requests[0].reject(new Error('upload failed'))
    await view.flush()
    expect(cards(view.host)).toHaveLength(0)
    expect(view.model.value).toEqual(change === 'replace' ? [second] : [])
    expect(view.host.textContent).not.toContain(first.name)
    if (change === 'replace') expect(view.host.textContent).toContain(second.name)
  })

  it('drops a rejected multi-value only after explicit removal', async () => {
    const invalid = [first, 'old-key']
    const view = mountInput(FileInput, { model: invalid, props: { multi: true } })
    expect(view.host.textContent).toContain('Invalid asset value.')
    expect(view.model.value).toEqual(invalid)
    removeButton(view.host, 'Remove invalid value').click()
    await view.flush()
    expect(view.model.value).toEqual([first])
    expect(view.host.textContent).not.toContain('Invalid asset value.')
  })
})

describe('FileInput form submission', () => {
  it('blocks submission until every concurrent upload finishes', async () => {
    const { view, form, requests, submit } = await uploadForm(pdf(), pdf(second.name))
    const button = view.find<HTMLButtonElement>('button[type=submit]')!
    expect(button.disabled).toBe(true)
    await form.submit()
    expect(submit).not.toHaveBeenCalled()
    requests[1].resolve(second)
    await flush()
    expect(form.inputPending).toBe(true)
    await form.submit()
    expect(submit).not.toHaveBeenCalled()
    requests[0].resolve(first)
    await flush()
    expect(form.inputPending).toBe(false)
    expect(button.disabled).toBe(false)
    view.find('form')!.dispatchEvent(new Event('submit'))
    await flush()
    expect(submit).toHaveBeenCalledWith({ files: [first, second] }, expect.objectContaining({ context: {} }))
  })

  it('retains a failed upload error after a sibling succeeds until a new selection', async () => {
    const { view, form, requests, submit } = await uploadForm(pdf(), pdf(second.name))
    await form.submit()
    requests[0].reject(new Error('first upload failed'))
    await flush()
    expect(view.text()).toContain('first upload failed')
    expect(form.inputPending).toBe(true)
    await form.submit()
    expect(submit).not.toHaveBeenCalled()
    requests[1].resolve(second)
    await flush()
    expect(form.inputPending).toBe(false)
    expect(view.text()).toContain('first upload failed')
    expect(submit).not.toHaveBeenCalled()
    await form.submit()
    expect(submit).not.toHaveBeenCalled()
    selectFiles(view.host, pdf('recovery.pdf'))
    await flush()
    expect(view.text()).not.toContain('first upload failed')
    expect(form.inputPending).toBe(true)
    const recovery = asset('recovery.pdf')
    requests[2].resolve(recovery)
    await flush()
    await form.submit()
    expect(submit).toHaveBeenCalledWith({ files: [second, recovery] }, expect.objectContaining({ context: {} }))
  })

  it('releases a hidden field and ignores its late result', async () => {
    const { requests, upload } = pendingUploads()
    const submit = vi.fn(async () => undefined)
    const show = ref(true)
    const view = mountCore(Form, {
      fields: {
        toggle: { label: 'Toggle', renderer: 'text' },
        file: () => ({ label: 'File', renderer: 'file', visible: show.value }),
      },
      schema: z.object({ toggle: z.string(), file: z.custom<AssetValue | null>().optional() }),
      initialData: { toggle: '', file: null }, submit,
    }, { adapters: adapters(upload) })
    await flush()
    selectFiles(view.host, pdf())
    await flush()
    const form = view.exposed() as { inputPending: boolean }
    expect(form.inputPending).toBe(true)
    show.value = false
    await flush()
    expect(view.find('input[type=file]')).toBeNull()
    expect(form.inputPending).toBe(false)
    requests[0].resolve(first)
    await flush()
    expect(form.inputPending).toBe(false)
    view.find('form')!.dispatchEvent(new Event('submit'))
    await flush()
    expect(submit).toHaveBeenCalledWith({ toggle: '' }, expect.objectContaining({ context: {} }))
  })

  it('releases all concurrent work on unmount', async () => {
    const { view, form, requests, submit } = await uploadForm(pdf(), pdf(second.name))
    view.unmount()
    requests[0].resolve(first)
    requests[1].resolve(second)
    await flush()
    expect(form.inputPending).toBe(false)
    expect(submit).not.toHaveBeenCalled()
  })

  it('permits submission after reset when pending work settles', async () => {
    const { form, requests, submit } = await uploadForm(pdf())
    form.reset()
    await flush()
    expect(form.inputPending).toBe(true)
    requests[0].resolve(first)
    await flush()
    expect(form.inputPending).toBe(false)
    await form.submit()
    expect(submit).toHaveBeenCalledWith({ files: [first] }, expect.objectContaining({ context: {} }))
  })
})
