import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, ref, type VNodeChild } from 'vue'
import { z } from 'zod/v4'
import { mountCore, flush as settle } from './harness'
import type { FormFieldContext, FormInputSlotProps } from '../../../forms/contracts'
import type { RecordLoadContext } from '../../../contracts/load'
import type { TableColumnContext } from '../../../tables/contracts'
import { defineForm } from '../../../forms/defineForm'
import { defineResource } from '../../../resources/defineResource'
import { defineTable } from '../../../tables/defineTable'
import Form from '../Form.vue'
import FormView from '../../views/FormView.vue'
import TextInput from '../../inputs/TextInput.vue'
import './browser.css'

function mountFormBrowser(render: () => VNodeChild) {
  return mountCore({ render }, {}).host
}

describe('Form control contracts in the browser', () => {
  it('replaces the complete field configuration while preserving the edited value', async () => {
    const form = defineForm({
      schema: z.object({ mode: z.string(), body: z.string() }),
      fields: {
        mode: { renderer: 'text' },
        body: ({ draft }) => draft.mode === 'expanded'
          ? { renderer: 'textarea', span: 4, props: { placeholder: 'expanded', disabled: true } }
          : draft.mode === 'hidden'
            ? { renderer: 'text', span: 2, visible: false }
            : { renderer: 'text', span: 2, props: { placeholder: 'compact', disabled: false } },
      },
    })
    const modelValue = ref({ mode: 'compact', body: 'Saved body' })
    const host = mountFormBrowser(() => h(Form, {
      ...form,
      modelValue: modelValue.value,
      'onUpdate:modelValue': (value) => { modelValue.value = value },
    }))
    await settle()

    const authoredInput = host.querySelector<HTMLInputElement>('input[id$="-field-body"]')
    const field = authoredInput?.closest('.is-form-field')
    expect(authoredInput?.value).toBe('Saved body')
    expect(authoredInput?.placeholder).toBe('compact')
    expect(field?.getAttribute('style')).toContain('span 2')

    const modeInput = host.querySelector<HTMLInputElement>('input[id$="-field-mode"]')
    if (!modeInput) throw new Error('The mode input did not render.')
    modeInput.value = 'expanded'
    modeInput.dispatchEvent(new Event('input', { bubbles: true }))
    await settle()

    await vi.waitFor(() => expect(host.querySelector('textarea')).not.toBeNull())
    const dynamicInput = host.querySelector<HTMLTextAreaElement>('textarea')
    expect(dynamicInput?.value).toBe('Saved body')
    expect(dynamicInput?.placeholder).toBe('expanded')
    expect(dynamicInput?.disabled).toBe(true)
    expect(dynamicInput?.closest('.is-form-field')?.getAttribute('style')).toContain('span 4')
    expect(modelValue.value.body).toBe('Saved body')

    const expandedMode = host.querySelector<HTMLInputElement>('input[id$="-field-mode"]')!
    expandedMode.value = 'hidden'
    expandedMode.dispatchEvent(new Event('input', { bubbles: true }))
    await settle()

    expect(host.querySelector('[id$="-field-body"]')).toBeNull()
    expect(modelValue.value.body).toBe('Saved body')
  })

  it('loads a binding-time create draft with request parameters and field context', async () => {
    type WorkspaceContext = { workspaceId: string }
    type CreateInput = { name: string }
    const schema = z.object({ name: z.string() })
    const load = async ({ searchParameters }: RecordLoadContext) => ({
      name: `Prepared ${String(searchParameters?.invitation)}`,
    })
    const resource = defineResource({
      key: 'binding-create-load-browser',
      identity: (record: { id: string }) => record.id,
      create: {
        permission: null,
        load,
        ...defineForm({
          schema,
          fields: {
            name: ({ context }: FormFieldContext<CreateInput, WorkspaceContext>) => ({
              renderer: 'text',
              props: { placeholder: context.workspaceId },
            }),
          },
          submit: async (output) => ({ id: 'created', ...output }),
        }),
      },
    })
    const host = mountFormBrowser(() => h(FormView, {
      resource, mode: 'create', context: { workspaceId: 'Workspace North' }, scope: { invitation: 'from invitation' },
    }))

    await vi.waitFor(async () => {
      await settle()
      const input = host.querySelector<HTMLInputElement>('input[id$="-field-name"]')
      expect(input?.value).toBe('Prepared from invitation')
      expect(input?.placeholder).toBe('Workspace North')
    })
  })

  it('keeps remote selections across resolver reevaluation for Select, Radio, Checkbox, and Lookup fields', async () => {
    const optionSchema = z.object({ id: z.string(), name: z.string() })
    type Option = z.output<typeof optionSchema>
    type Draft = { note?: string | null; selectId?: string | null; radioId?: string | null; checked?: Option[] | null; lookupId?: string | null }
    const option = { id: 'one', name: 'One' }
    const options = (namespace: string) => ({ namespace, load: async () => [option], pick: 'id', view: 'name' } as const)
    const table = defineTable({ schema: optionSchema, columns: { name: {} } })
    const form = defineForm({
      schema: z.object({ note: z.string(), selectId: z.string(), radioId: z.string(), checked: z.array(optionSchema), lookupId: z.string() }),
      fields: {
        note: { renderer: 'text' },
        selectId: ({ draft }) => ({
          renderer: 'select',
          span: draft.note ? 6 : 12,
          props: options('resolver-select'),
        }),
        radioId: ({ draft }) => ({
          renderer: 'radio',
          label: draft.note ? 'Edited choice' : 'Choice',
          span: draft.note ? 6 : 12,
          props: options('resolver-radio'),
        }),
        checked: ({ draft }) => ({
          renderer: 'checkbox-group',
          span: draft.note ? 6 : 12,
          props: options('resolver-checkbox'),
        }),
        lookupId: ({ draft }) => ({
          renderer: 'lookup',
          span: draft.note ? 6 : 12,
          props: {
            table,
            load: async () => ({ data: [option], meta: { total: 1, page: 1, pageSize: 5 } }),
            loadDetail: async () => option,
            pick: 'id',
            view: 'name',
          },
        }),
      },
    })
    const modelValue = ref<Draft>({ note: '', selectId: 'one', radioId: 'one', checked: [option], lookupId: 'one' })
    const host = mountFormBrowser(() => h(Form, {
      ...form,
      modelValue: modelValue.value,
      'onUpdate:modelValue': (value) => { modelValue.value = value },
    }))
    const checkSelection = (label: string) => vi.waitFor(async () => {
      await settle()
      expect(host.querySelector('[role="radio"]')?.getAttribute('aria-checked')).toBe('true')
      expect(host.querySelector('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('true')
      expect(host.querySelector('[id$="-field-radioId-label"]')?.textContent).toContain(label)
      expect(host.querySelector('[role="radiogroup"]')?.textContent).toContain('One')
      expect(host.querySelector('[role="group"]')?.textContent).toContain('One')
      expect(host.querySelector<HTMLInputElement>('input[role="combobox"][id$="-field-selectId"]')?.value).toBe('One')
      expect(host.querySelector('[id$="-field-lookupId"]')?.textContent?.trim()).toBe('One')
    }, { timeout: 10_000 })

    await checkSelection('Choice')
    await userEvent.fill(host.querySelector<HTMLInputElement>('input[id$="-field-note"]')!, 'Changed')
    await checkSelection('Edited choice')
    expect.soft(modelValue.value).toMatchObject({ note: 'Changed', selectId: 'one', radioId: 'one', checked: [option], lookupId: 'one' })
  })

  it('shows one field label for built-in controls and a custom input slot', async () => {
    const host = mountFormBrowser(() => h(Form, {
      schema: z.object({ quantity: z.number(), confirmed: z.boolean(), active: z.boolean(), note: z.string() }),
      modelValue: { quantity: 2, confirmed: false, active: false, note: '' },
      fields: {
        quantity: { renderer: 'number', label: 'Order quantity', props: { label: 'Renderer quantity' } },
        confirmed: { renderer: 'checkbox', label: 'Confirm order' },
        active: { renderer: 'switch', label: 'Enable alerts' },
        note: { renderer: 'text', label: 'Delivery note' },
      },
    }, {
      'input:note': ({ controlBindings }: FormInputSlotProps<{ note: string }, 'note'>) => h('input', controlBindings),
    }))

    await vi.waitFor(() => {
      expect(host.querySelector('input[id$="-field-quantity"]')).not.toBeNull()
      expect(host.querySelector('[role="checkbox"]')).not.toBeNull()
      expect(host.querySelector('[role="switch"]')).not.toBeNull()
    })

    expect(host.innerText).not.toContain('Renderer quantity')
    for (const label of ['Order quantity', 'Confirm order', 'Enable alerts', 'Delivery note']) {
      expect(host.innerText.split(label).length - 1, label).toBe(1)
    }
    expect(host.querySelector<HTMLLabelElement>('label[for$="-field-note"]')?.control)
      .toBe(host.querySelector('input[id$="-field-note"]'))
  })

  it('labels an M3 switch once and links its supporting message through defineForm', async () => {
    const modelValue = ref({ active: false })
    const form = defineForm({
      schema: z.object({ active: z.boolean() }),
      fields: {
        active: {
          renderer: 'switch',
          label: 'Active account',
          props: { description: 'Allow sign in', helperMessage: 'This takes effect immediately.' },
        },
      },
    })
    const host = mountFormBrowser(() => h(Form, {
      ...form,
      modelValue: modelValue.value,
      'onUpdate:modelValue': (value) => { modelValue.value = value },
    }))
    await vi.waitFor(() => expect(host.querySelector('[role="switch"]')).not.toBeNull())

    const control = host.querySelector<HTMLButtonElement>('[role="switch"]')!
    const labels = host.querySelectorAll<HTMLLabelElement>(`label[for="${control.id}"]`)
    expect(labels).toHaveLength(1)
    expect(labels[0]?.control).toBe(control)
    expect(labels[0]?.textContent).toContain('Active account')
    expect(host.textContent).toContain('Allow sign in')

    const descriptionId = control.getAttribute('aria-describedby')
    expect(descriptionId?.trim().split(/\s+/)).toHaveLength(1)
    expect(document.getElementById(descriptionId ?? '')?.textContent).toBe('This takes effect immediately.')

    await userEvent.click(labels[0]!)
    expect(control.getAttribute('aria-checked')).toBe('true')
    expect(modelValue.value.active).toBe(true)
  })

  it('keeps a static Lookup context local and inherits the Form context when absent', async () => {
    type WorkspaceContext = { workspaceId: string }
    type LookupInput = { ownerId: string; scopeLabel: string }
    const workspaceTable = defineTable({
      schema: z.object({ id: z.string(), name: z.string() }),
      columns: {
        name: ({ context }: TableColumnContext<WorkspaceContext>) => ({ read: () => context.workspaceId }),
      },
    })
    const schema = z.object({ ownerId: z.string(), scopeLabel: z.string() })
    const rows = [{ id: 'one', name: 'Option one' }]
    const form = (context?: WorkspaceContext) => defineForm({
      schema,
      fields: {
        ownerId: { renderer: 'lookup', props: { table: workspaceTable, data: rows, pick: 'id', view: 'name', ...(context && { context }) } },
        scopeLabel: ({ context }: FormFieldContext<LookupInput, WorkspaceContext>) => ({ renderer: 'text', props: { placeholder: context.workspaceId } }),
      },
    })
    const local = form({ workspaceId: 'Field local' })
    const cases = [
      { ...local, expected: 'Field local' },
      { ...local, context: { workspaceId: 'Outer replacement' }, expected: 'Field local' },
      { ...form(), context: { workspaceId: 'Outer inherited' }, expected: 'Outer inherited' },
    ]
    const host = mountFormBrowser(() => h('div', cases.map(({ expected, ...props }) =>
      h(Form, { ...props, modelValue: { ownerId: 'one', scopeLabel: '' } }))))
    await settle()
    const triggers = host.querySelectorAll<HTMLElement>('[data-slot="lookup-trigger"]')
    expect(triggers).toHaveLength(cases.length)
    for (const [index, { expected }] of cases.entries()) {
      triggers[index]!.click()
      await settle()
      const dialog = document.body.querySelector('[role="dialog"]')!
      expect(dialog.textContent).toContain(expected)
      dialog.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click()
      await vi.waitFor(() => expect(document.body.querySelector('[role="dialog"]')).toBeNull())
    }
  })

  it('blocks Save when the real DateInput retains invalid pasted text', async () => {
    const modelValue = ref<{ date?: string }>({ date: '2026-02-15' })
    const submitResult = vi.fn(async (data: { date?: string }) => data)
    const host = mountFormBrowser(() => h(Form, {
      schema: z.object({ date: z.string().optional() }),
      fields: { date: { renderer: 'date', props: { teleport: false } } },
      modelValue: modelValue.value,
      'onUpdate:modelValue': (value) => { modelValue.value = value },
      submit: submitResult,
    }))
    const field = 'input[id$="-field-date"]'
    await vi.waitFor(() => expect(host.querySelector(field)).not.toBeNull())

    const input = host.querySelector<HTMLInputElement>(field)
    if (!input) throw new Error('DateInput did not render its real text input.')
    input.focus()
    const clipboard = new DataTransfer()
    clipboard.setData('text/plain', 'not-a-date')
    input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData: clipboard }))
    input.value = 'not-a-date'
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: 'not-a-date' }))
    await vi.waitFor(() => expect(input.value).toBe('not-a-date'))
    expect(modelValue.value.date).toBe('2026-02-15')

    const save = host.querySelector<HTMLButtonElement>('form button[type="submit"]')
    if (!save) throw new Error('The Save action did not render.')
    save.click()
    await settle()

    expect(submitResult).not.toHaveBeenCalled()
    expect(host.textContent).toContain('Enter a valid date.')

    input.value = '2026-02-20'
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: '2026-02-20' }))
    await vi.waitFor(() => expect(modelValue.value.date).toBe('2026-02-20'))
    save.click()
    await vi.waitFor(() => expect(submitResult).toHaveBeenCalledOnce())

    expect(submitResult.mock.calls[0]?.[0]).toEqual({ date: '2026-02-20' })
  })

  it('keeps invalid numeric TextInput drafts local and submits only valid or unset values', async () => {
    const directValue = ref<string | number | undefined>(8)
    const managedValue = ref<{ amount?: number }>({ amount: 8 })
    const directValidationErrors = vi.fn()
    const submitted = vi.fn(async (value: { amount?: number }) => value)
    const form = defineForm({
      schema: z.object({ amount: z.number().optional() }),
      fields: { amount: { renderer: 'text', props: { constraint: ['number'] as const } } },
      submit: submitted,
    })
    const host = mountFormBrowser(() => h('div', [
      h(TextInput, {
        constraint: ['number'],
        modelValue: directValue.value,
        'onUpdate:modelValue': value => { directValue.value = value },
        'onValidation:error': directValidationErrors,
      }),
      h(Form, {
        ...form,
        modelValue: managedValue.value,
        'onUpdate:modelValue': value => { managedValue.value = value },
      }),
    ]))
    await settle()
    const inputs = [...host.querySelectorAll('input')]
    const save = host.querySelector<HTMLButtonElement>('button[type="submit"]')!
    expect(inputs).toHaveLength(2)
    async function edit(text: string, inputType: string) {
      for (const input of inputs) {
        input.value = text
        input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType, data: text || null }))
      }
      await settle()
    }

    for (const text of ['.', '12abc', '9'.repeat(400)]) {
      await edit(text, text === '.' ? 'insertText' : 'insertFromPaste')
      expect(inputs.map(input => input.value)).toEqual([text, text])
      expect(directValue.value).toBe(8)
      expect(managedValue.value.amount).toBe(8)
      expect(directValidationErrors).toHaveBeenLastCalledWith('Enter a valid number.')
    }
    save.click()
    await settle()
    expect(submitted).not.toHaveBeenCalled()
    expect(host.textContent).toContain('Enter a valid number.')

    for (const [index, value] of [6, undefined, 4].entries()) {
      await edit(String(value ?? ''), value === undefined ? 'deleteContentBackward' : 'insertText')
      expect(directValue.value).toBe(value)
      expect(managedValue.value.amount).toBe(value)
      expect(directValidationErrors).toHaveBeenLastCalledWith(undefined)
      expect(host.textContent).not.toContain('Enter a valid number.')
      save.click()
      await vi.waitFor(() => expect(submitted).toHaveBeenCalledTimes(index + 1))
      expect(submitted.mock.calls[index]?.[0].amount).toBe(value)
    }
  })

  it('blocks Enter after a post-write failure and keeps the warning visible', async () => {
    const submit = vi.fn(async () => {
      throw Object.assign(new Error('The write may have completed.'), { postWrite: true })
    })
    const host = mountFormBrowser(() => h(Form, {
      schema: z.object({ name: z.string() }),
      fields: { name: { renderer: 'text' } },
      initialData: { name: 'Ada' },
      submit,
    }))
    await settle()

    const name = host.querySelector<HTMLInputElement>('input[id$="-field-name"]')
    const save = host.querySelector<HTMLButtonElement>('button[type="submit"]')
    if (!name || !save) throw new Error('The Form controls did not render.')
    await userEvent.click(save)
    await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce())
    expect(save.disabled).toBe(true)
    expect(host.textContent).toContain('Check the record before starting another save.')

    await userEvent.click(name)
    await userEvent.keyboard('{Enter}')
    await settle()

    expect(submit).toHaveBeenCalledOnce()
    expect(host.textContent).toContain('Check the record before starting another save.')
  })
})
