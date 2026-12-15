import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h } from 'vue'
import { z } from 'zod'
import type { AssetAdapter, AssetValue as Asset } from '../../../assets/contracts'
import Form from '../../core/Form.vue'
import { asset, frame, mountInput, testAssetAdapter } from './harness'

const schema = z.object({ file: z.custom<Asset | null>() })
const fields = { file: { label: 'File', renderer: 'file' } }
const textFile = (name: string) => new File([name + ' text'], name + '.txt', { type: 'text/plain' })
const pdf = (name: string) => new File([name], name + '.pdf', { type: 'application/pdf' })

async function mountForm<T>(model: T, props: Record<string, unknown>, upload?: AssetAdapter['upload']) {
  const view = mountInput(Form, {
    model,
    props: { initialData: model, ...props },
    adapters: { assets: upload ? { ...testAssetAdapter, upload } : undefined },
    slots: upload ? undefined : {
      actions: ({ reset }) => [
        h('button', { type: 'button', onClick: reset }, 'Restore'),
        h('button', { type: 'submit' }, 'Submit'),
      ],
    },
  })
  await frame(1)
  const button = view.find<HTMLButtonElement>('button[type="submit"]')
  const input = view.find<HTMLInputElement>('input[type="file"]')
  return {
    ...view, input, button,
    async select(file: File) {
      const transfer = new DataTransfer()
      transfer.items.add(file)
      input.files = transfer.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
      await frame(1)
    },
  }
}

function localForm(file: File | null = null) {
  const action = vi.fn(async (_text: string) => undefined)
  const view = mountForm({ file }, {
    schema: z.object({ file: z.instanceof(File).nullable() }),
    fields: { file: { label: 'Source file', renderer: 'file', props: { mode: 'file', accept: ['.txt'] } } },
    submit: async ({ file }: { file: File | null }) => file && action(await file.text()),
  })
  return { view, action }
}

describe('FileInput browser behavior', () => {
  it('restores a local File in a managed form without an asset adapter and submits its text', async () => {
    const baseline = textFile('baseline')
    const replacement = textFile('replacement')
    const { view, action } = localForm(baseline)
    const { host, model, select, button } = await view
    await select(replacement)
    expect(model.value.file).toBe(replacement)

    await userEvent.click([...host.querySelectorAll('button')].find(button => button.textContent === 'Restore')!)
    await frame(1)
    expect(model.value.file).toBe(baseline)
    button.click()
    await vi.waitFor(() => expect(action).toHaveBeenCalledWith('baseline text'))
  })

  it('accepts a dropped File in local mode without an asset adapter', async () => {
    const { model, host } = await localForm().view
    const file = textFile('dropped')
    const transfer = new DataTransfer()
    transfer.items.add(file)
    host.querySelector('.outline-dashed')!.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: transfer }))
    await frame(1)
    expect(model.value.file).toBe(file)
  })

  it.each([false, true])('links the label and validation alert to the same control after upload=%s', async (uploaded) => {
    const message = uploaded ? 'Choose an accepted file' : 'Choose a file'
    const file = z.custom<Asset | null>().refine(value => uploaded ? value?.name === 'accepted.pdf' : value !== null, message)
    const { button, host, input, select } = await mountForm({ file: null }, {
      schema: z.object({ file }), fields, submit: async () => undefined,
    }, async () => asset('rejected.pdf'))
    button.click()
    await frame(1)
    const label = host.querySelector<HTMLLabelElement>('label[for]')!
    expect(input.getAttribute('aria-describedby')).not.toBeNull()
    if (uploaded) {
      await select(pdf('rejected'))
      expect(host.querySelector('input[type="file"]')).toBe(input)
      expect(host.textContent).toContain('rejected.pdf')
    }
    expect(input.id).not.toBe('')
    expect(label.htmlFor).toBe(input.id)
    expect(document.getElementById(input.id)).toBe(input)
    expect(input.getAttribute('aria-invalid')).toBe('true')
    const errorId = input.getAttribute('aria-describedby')
    expect(host.querySelector(`#${errorId}[role="alert"]`)?.textContent).toContain(message)
  })

  it('uploads sequential multi-file selections and keeps the add controls available', async () => {
    const upload = vi.fn(async (file: Blob) => asset((file as File).name))
    const { model, host, input, select } = await mountForm({ files: [] }, {
      schema: z.object({ files: z.array(z.custom<Asset>()) }),
      fields: { files: { label: 'Files', renderer: 'file', props: { multi: true } } },
    }, upload)
    const expected: Asset[] = []
    for (const name of ['first', 'second']) {
      await select(pdf(name))
      expected.push(asset(name + '.pdf'))
      expect(model.value.files).toEqual(expected)
      for (const file of expected) expect(host.textContent).toContain(file.name)
      expect(host.textContent).toContain('Drop files here')
      expect(host.querySelector('input[type="file"]')).toBe(input)
      expect(input.disabled).toBe(false)
    }
    expect(upload).toHaveBeenCalledTimes(2)
  })

  it('blocks button and Enter submission during a deferred upload, then submits once', async () => {
    const upload = Promise.withResolvers<Asset>()
    const submit = vi.fn(async (_data: unknown) => undefined)
    const stored = asset('stored.pdf')
    const notesValue = 'Retain the signed copy'
    const { select, host, button, model } = await mountForm({ file: null, notes: notesValue }, {
      schema: schema.extend({ notes: z.string() }),
      fields: { ...fields, notes: { renderer: 'text', label: 'Notes' } }, submit,
    }, () => upload.promise)
    await select(pdf('first'))
    const form = host.querySelector('form')!
    const notes = host.querySelector<HTMLInputElement>('input[type="text"]')!
    expect(button.disabled).toBe(true)

    button.click()
    await userEvent.click(notes)
    await userEvent.keyboard('{Enter}')
    form.requestSubmit()
    await frame(1)
    expect(submit).not.toHaveBeenCalled()

    upload.resolve(stored)
    await frame(1)
    expect(button.disabled).toBe(false)
    expect(model.value.file).toEqual(stored)
    expect(host.textContent).toContain(stored.name)
    expect(submit).not.toHaveBeenCalled()

    await userEvent.keyboard('{Enter}')
    await frame(1)
    expect(submit).toHaveBeenCalledTimes(1)
    expect(submit.mock.calls[0]?.[0]).toEqual({ file: stored, notes: notesValue })
  })
})
