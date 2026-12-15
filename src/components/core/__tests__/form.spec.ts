import { defineComponent, h, onMounted, onUnmounted, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import Form from '../Form.vue'
import TextInput from '../../inputs/TextInput.vue'
import type { FormFieldContext } from '../../../forms/contracts'
import type { FormPublisher } from '../../../forms/draft'
import { type FormHandle, flush, mountCore, fieldInput, setText } from './harness'
import { defineForm } from '../../../forms/defineForm'
import { defineFormOutput } from '../../../forms/draft'

const mount = (props: Record<string, unknown>) => mountCore<FormHandle>(Form, props)

function submit(view: ReturnType<typeof mountCore>) {
  view.find<HTMLFormElement>('form')!.requestSubmit()
  return flush()
}

describe('Form session', () => {
  it('isolates published outputs from drafts, writes and other editor identities', async () => {
    const output = defineFormOutput<{ eligible: boolean }>()
    const Publisher = defineComponent({
      props: { modelValue: String },
      emits: { evaluated: (_value: { eligible: boolean }) => true, 'update:modelValue': (_value: string) => true },
      setup(_props, { emit }) { return () => h('button', { type: 'button', onClick: () => emit('evaluated', { eligible: true }) }, 'Evaluate') },
    })
    const write = vi.fn(async (value: object) => value)
    let previousPublish: FormPublisher | undefined
    const fields = {
      name: ({ publish }: FormFieldContext<{ name: string; dependent?: string }>) => {
        previousPublish ??= publish
        return { renderer: Publisher, props: { onEvaluated: (value: { eligible: boolean }) => publish(output, value) } }
      },
      dependent: ({ outputs }: FormFieldContext<{ name: string; dependent?: string }>) => ({ renderer: 'text', visible: outputs.get(output)?.eligible === true }),
    }
    const form = { schema: z.object({ name: z.string(), dependent: z.string().optional() }), fields, initialData: { name: 'Ada' }, submit: write }
    const first = mount({ ...form, id: 1 })
    const second = mount(form)
    await flush()
    first.find<HTMLButtonElement>('button')!.click()
    await flush()
    expect(first.find('input')).not.toBeNull()
    expect(second.find('input')).toBeNull()
    await submit(first)
    expect(write.mock.calls[0]?.[0]).toEqual({ name: 'Ada' })
    second.find<HTMLButtonElement>('button')!.click()
    await flush()
    expect(second.find('input')).not.toBeNull()
    expect(second.exposed().dirty).toBe(false)
    second.exposed().reset()
    await flush()
    expect(second.find('input')).toBeNull()
    await first.setProps({ id: 2 })
    expect(first.find('input')).toBeNull()
    previousPublish?.(output, { eligible: true })
    await flush()
    expect(first.find('input')).toBeNull()
  })

  it('applies attempt visibility to control validity without clearing the editable draft', async () => {
    const Invalid = defineComponent({
      props: { modelValue: String },
      emits: { 'validation:error': (_message: string) => true },
      setup(_props, { emit }) { onMounted(() => emit('validation:error', 'Complete all answers')); return () => h('input') },
    })
    const write = vi.fn(async (value: object) => value)
    const view = mount({
      schema: z.object({ intent: z.enum(['pending', 'complete']).default('complete'), answers: z.string().optional() }),
      initialData: { intent: 'complete', answers: 'partial' },
      fields: { answers: ({ draft }: FormFieldContext<{ intent: 'pending' | 'complete'; answers?: string }>) => ({ renderer: Invalid, visible: draft.intent !== 'pending' }) },
      submit: write,
    })
    await flush()
    const run = view.exposed().submit
    await run({ values: { intent: 'pending' } })
    expect(write.mock.calls[0]?.[0]).toEqual({ intent: 'pending' })
    expect(view.exposed().draft).toEqual({ intent: 'complete', answers: 'partial' })
    await run()
    expect(write).toHaveBeenCalledOnce()
    expect(view.exposed().dirty).toBe(false)
  })

  it('renders a direct component without registration and retains form validation and disabled state', async () => {
    const LocalInput = defineComponent({
      props: { modelValue: String, disabled: Boolean, error: String, required: Boolean, id: String },
      emits: { 'update:modelValue': (value: string) => typeof value === 'string' },
      setup(props, { emit }) {
        return () => h(TextInput, { ...props, constraint: ['text'], 'onUpdate:modelValue': (value) => emit('update:modelValue', String(value)) })
      },
    })
    const disabled = ref(false)
    const write = vi.fn(async (value: { name: string }) => value)
    const view = mount({
      schema: z.object({ name: z.string().min(2) }),
      fields: { name: () => ({ renderer: LocalInput, props: { disabled: disabled.value } }) },
      initialData: { name: '' },
      submit: write,
    })
    await flush()
    await submit(view)
    expect(write).not.toHaveBeenCalled()
    expect(view.find('[aria-invalid="true"]')).not.toBeNull()
    setText(view, 'name', 'Ada')
    await flush()
    await submit(view)
    expect(write).toHaveBeenCalledExactlyOnceWith({ name: 'Ada' }, expect.objectContaining({ context: {} }))
    disabled.value = true
    await flush()
    expect(view.find<HTMLInputElement>('input')?.disabled).toBe(true)
  })

  it('remounts a changed direct renderer while retaining its form-owned draft', async () => {
    const leftUnmounted = vi.fn()
    const rightMounted = vi.fn()
    const Left = defineComponent({
      setup() {
        onUnmounted(leftUnmounted)
        return () => h(TextInput)
      },
    })
    const Right = defineComponent({
      setup() {
        onMounted(rightMounted)
        return () => h(TextInput)
      },
    })
    const renderer = ref(Left)
    const view = mount({
      schema: z.object({ name: z.string() }),
      fields: { name: () => ({ renderer: renderer.value }) },
      initialData: { name: 'Ada' },
      submit: vi.fn(),
    })
    await flush()
    renderer.value = Right
    await flush()
    expect(leftUnmounted).toHaveBeenCalledOnce()
    expect(rightMounted).toHaveBeenCalledOnce()
    expect(view.exposed().draft).toEqual({ name: 'Ada' })
  })

  it('uses attempt values before validation without changing the draft or the next native submit', async () => {
    const validator = vi.fn((_context: unknown) => undefined)
    const write = vi.fn(async (value: { intent: string; name: string }) => value)
    const view = mount({
      schema: z
        .object({ name: z.string(), intent: z.enum(['pending', 'complete']).default('complete') })
        .refine((value) => value.intent !== 'pending', { message: 'Pending rejected' })
        .transform((value) => ({ ...value, name: value.name.toUpperCase() })),
      initialData: { name: 'Ada' },
      fields: { name: { renderer: 'text' } },
      validators: [{ validate: validator }],
      submit: write,
    })
    await flush()
    const run = view.exposed().submit
    await run({ values: { intent: 'pending' } })
    expect(view.text()).toContain('Pending rejected')
    expect(write).not.toHaveBeenCalled()
    expect(view.exposed().draft).toEqual({ name: 'Ada' })
    expect(view.exposed().dirty).toBe(false)
    await submit(view)
    expect(write).toHaveBeenCalledExactlyOnceWith({ name: 'ADA', intent: 'complete' }, expect.objectContaining({ context: {} }))
    expect(validator).toHaveBeenCalledOnce()
  })

  it('captures the first attempt values and keeps hidden fields omitted', async () => {
    const waiting = Promise.withResolvers<void>()
    const seen: unknown[] = []
    const onSubmitted = vi.fn()
    const resolveSecret = vi.fn(({ draft }: FormFieldContext<{ intent: string }>) => ({ renderer: 'text', visible: draft.intent === 'complete' }))
    const write = vi.fn(async (value: object) => {
      seen.push(value)
      await waiting.promise
      return 'saved'
    })
    const validator = vi.fn((_context: unknown) => undefined)
    const view = mount({
      schema: z.object({ name: z.string(), secret: z.string().optional(), intent: z.string() }),
      fields: { name: { renderer: 'text' }, secret: resolveSecret },
      initialData: { name: 'Ada', secret: 'saved', intent: 'complete' },
      validators: [{ validate: validator }],
      submit: write,
      onSubmitted,
    })
    await flush()
    const run = view.exposed().submit
    resolveSecret.mockClear()
    const values = { intent: 'pending', secret: 'injected' }
    const first = run({ values })
    values.intent = 'changed'
    const second = run({ values: { intent: 'complete' } })
    await flush()
    expect(resolveSecret).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ draft: expect.objectContaining({ intent: 'pending' }) }))
    expect(seen).toEqual([{ name: 'Ada', intent: 'pending' }])
    expect(validator.mock.calls[0]?.[0]).toMatchObject({ draft: { intent: 'pending' }, data: { intent: 'pending' } })
    expect(view.exposed().dirty).toBe(false)
    expect(view.exposed().draft).toEqual({ name: 'Ada', secret: 'saved', intent: 'complete' })
    waiting.resolve()
    await Promise.all([first, second])
    expect(write).toHaveBeenCalledOnce()
    expect(onSubmitted).toHaveBeenCalledExactlyOnceWith({
      result: 'saved',
      values: { name: 'Ada', intent: 'pending' },
    })
  })


  it.each([
    [z.object({ name: z.string(), secret: z.string() }), 'secret:'],
    [z.object({ name: z.string() }).refine(() => false, 'The form is incomplete.'), 'The form is incomplete.'],
  ] as const)('shows unmatched and root errors in the summary: %s', async (schema, message) => {
    const save = vi.fn()
    const view = mount({ schema, fields: { name: { renderer: 'text' } }, initialData: { name: 'Ada' }, submit: save })
    await submit(view)
    expect(view.find('[role="alert"]')?.textContent).toContain(message)
    expect(save).not.toHaveBeenCalled()
  })

  it('uses per-session defaults and IDs while preserving explicit falsey and undefined values', async () => {
    const initialData = { text: '', amount: 0, active: false, nullable: null, missing: undefined }
    const overridden = vi.fn(() => 'unused')
    const generated = vi.fn().mockReturnValueOnce('first').mockReturnValueOnce('second')
    const props = {
      schema: z.object({
        text: z.string(), amount: z.number(), active: z.boolean(), nullable: z.string().nullable(),
        missing: z.string().optional(), generated: z.string(),
      }),
      fields: {
        text: { renderer: 'text', initialValue: overridden },
        amount: { renderer: 'number', initialValue: () => 7 },
        active: { renderer: 'switch', initialValue: () => true },
        nullable: { renderer: 'text', initialValue: overridden },
        missing: { renderer: 'text', initialValue: overridden },
        generated: { renderer: 'text', initialValue: generated },
      },
      initialData,
      submit: vi.fn(),
    }
    const values = [{}, {}]
    const view = mountCore(defineComponent(() => () => h('div', values.map(captured =>
      h(Form, props, Object.fromEntries(Object.keys(props.fields).map(key => [
        'input:' + key, ({ value }: { value: unknown }) => { Object.assign(captured, { [key]: value }) },
      ]))),
    ))), {})
    await flush()
    const forms = view.all('form')
    expect(forms).toHaveLength(2)
    expect(forms[0]?.id).not.toBe(forms[1]?.id)
    expect(values).toStrictEqual([{ ...initialData, generated: 'first' }, { ...initialData, generated: 'second' }])
    expect(generated).toHaveBeenCalledTimes(2)
    expect(overridden).not.toHaveBeenCalled()
  })

  it('keeps null in the draft while the non-nullable schema rejects it', async () => {
    const submitResult = vi.fn(async (data: { name: string }) => data)
    const view = mount({
      schema: z.object({ name: z.string() }),
      fields: { name: { renderer: 'text' } },
      modelValue: { name: null },
      submit: submitResult,
    })
    await flush()

    await submit(view)

    expect(view.exposed().draft).toMatchObject({ name: null })
    expect(submitResult).not.toHaveBeenCalled()
  })

  async function amountForm(props: Record<string, unknown> = {}) {
    const save = vi.fn()
    const view = mount({
      schema: z.object({ amount: z.number().optional() }),
      fields: { amount: { renderer: 'number' } },
      submit: save, ...props,
    })
    await vi.waitUntil(() => fieldInput(view, 'amount'))
    return { view, save }
  }

  it.each([
    ['12abc', undefined, 'insertFromPaste'],
    ['-', undefined, 'insertText'],
    ['-', 12, 'insertText'],
  ] as const)('prevents saving invalid %s over %s and lets users correct or clear it', async (invalid, amount, inputType) => {
    const { view, save } = await amountForm({ initialData: amount === undefined ? {} : { amount } })
    setText(view, 'amount', invalid, inputType)
    await submit(view)
    expect(save).not.toHaveBeenCalled()
    expect(view.text()).toContain('Enter a valid number.')
    setText(view, 'amount', '12')
    await submit(view)
    expect(save).toHaveBeenCalledExactlyOnceWith({ amount: 12 }, expect.anything())
    setText(view, 'amount', '', 'deleteContentBackward')
    await submit(view)
    expect(view.exposed().draft).toMatchObject({ amount: undefined })
    expect(save).toHaveBeenCalledTimes(2)
    expect(save.mock.calls[1]?.[0].amount).toBeUndefined()
  })

  it('clears a hidden control error and validates a fresh control when shown', async () => {
    const { view, save } = await amountForm({
      fields: { amount: ({ context }: { context: { visible: boolean } }) => ({ renderer: 'number', visible: context.visible }) },
      context: { visible: true },
    })
    setText(view, 'amount', '12abc', 'insertFromPaste')
    await view.setProps({ context: { visible: false } })
    expect(view.find('input')).toBeNull()
    await submit(view)
    expect(save).toHaveBeenCalledExactlyOnceWith({}, expect.objectContaining({ context: { visible: false } }))

    await view.setProps({ context: { visible: true } })
    await vi.waitUntil(() => fieldInput(view, 'amount'))
    await submit(view)
    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenLastCalledWith({}, expect.objectContaining({ context: { visible: true } }))
    expect(view.text()).not.toContain('Enter a valid number.')
    expect(fieldInput(view, 'amount').value).toBe('')
    setText(view, 'amount', '12abc', 'insertFromPaste')
    await submit(view)
    expect(save).toHaveBeenCalledTimes(2)
    expect(view.text()).toContain('Enter a valid number.')
    setText(view, 'amount', '15')
    await submit(view)
    expect(save).toHaveBeenCalledTimes(3)
    expect(save).toHaveBeenLastCalledWith({ amount: 15 }, expect.anything())
  })

  it('keeps invalid number text and its error when the parent updates another field', async () => {
    const { view, save } = await amountForm({
      schema: z.object({ name: z.string(), amount: z.number() }),
      fields: { name: { renderer: 'text' }, amount: { renderer: 'number' } },
      modelValue: { name: 'Before', amount: 12 },
    })
    const amountSelector = '[id$="-field-amount"]'
    setText(view, 'amount', '1.2.3')
    view.find(amountSelector)?.dispatchEvent(new FocusEvent('blur'))
    await flush()
    expect(view.text()).toContain('Enter a valid number.')

    await view.setProps({ modelValue: { name: 'After', amount: 12 } })
    expect(view.find<HTMLInputElement>('[id$="-field-name"]')?.value).toBe('After')
    expect(view.find<HTMLInputElement>(amountSelector)?.value).toBe('1.2.3')
    expect(view.text()).toContain('Enter a valid number.')
    await submit(view)
    expect(save).not.toHaveBeenCalled()

    await view.setProps({ modelValue: { name: 'After', amount: 20 } })
    expect(view.find<HTMLInputElement>(amountSelector)?.value).toBe('20')
    expect(view.text()).not.toContain('Enter a valid number.')
    await submit(view)
    expect(save).toHaveBeenCalledWith({ name: 'After', amount: 20 }, expect.anything())
  })

  it('invalidates submit validation when a control reports local text errors', async () => {
    const validationGate = Promise.withResolvers<void>()
    const validate = vi.fn(() => validationGate.promise)
    const { view, save } = await amountForm({ initialData: { amount: 12 }, validators: [{ validate }] })
    await submit(view)
    expect(validate).toHaveBeenCalledOnce()
    setText(view, 'amount', '1.2.3')
    await flush()
    validationGate.resolve()
    await flush()

    expect(validate.mock.calls[0]?.[0].signal.aborted).toBe(true)
    expect(save).not.toHaveBeenCalled()
    expect(view.text()).toContain('Enter a valid number.')
  })

  it.each([false, true])('parses once and accepts validation only if the draft stayed current (edit=%s)', async edit => {
    const pending = Promise.withResolvers<void>()
    const transform = vi.fn((value: string) => value.trim().toUpperCase())
    const validate = vi.fn(() => pending.promise)
    const save = vi.fn()
    const view = mount({
      schema: z.object({ name: z.string().transform(transform) }),
      fields: { name: { renderer: 'text' } }, initialData: { name: 'Ada' },
      validators: [{ validate }], submit: save,
    })
    await submit(view)
    expect(transform).toHaveBeenCalledOnce()
    expect(validate.mock.calls[0]?.[0].data).toEqual({ name: 'ADA' })
    expect(save).not.toHaveBeenCalled()
    if (edit) setText(view, 'name', 'Grace')
    pending.resolve()
    await flush()
    if (edit) {
      expect(save).not.toHaveBeenCalled()
      expect(view.exposed().draft).toMatchObject({ name: 'Grace' })
    } else expect(save).toHaveBeenCalledExactlyOnceWith({ name: 'ADA' }, expect.anything())
  })

  it('passes disabled to managed controls and custom slots during submission', async () => {
    const pending = Promise.withResolvers<void>()
    const view = mountCore<FormHandle>(Form, {
      schema: z.object({ name: z.string(), custom: z.string() }),
      fields: { name: { renderer: 'text' }, custom: { renderer: 'text' } },
      initialData: { name: 'Ada', custom: 'Value' },
      submit: () => pending.promise,
    }, { slots: { 'input:custom': (scope) => h('input', { 'data-custom': '', disabled: scope.disabled }) } })
    await flush()
    await submit(view)
    expect(view.find<HTMLInputElement>('input:not([data-custom])')?.disabled).toBe(true)
    expect(view.find<HTMLInputElement>('[data-custom]')?.disabled).toBe(true)
    pending.resolve()
    await flush()
    expect(view.find<HTMLInputElement>('input:not([data-custom])')?.disabled).toBe(false)
    expect(view.find<HTMLInputElement>('[data-custom]')?.disabled).toBe(false)
  })

  it.each(['fulfill', 'reject', 'uncertain'])('ignores late %s from a previous record during a write', async settlement => {
    const first = Promise.withResolvers<string>()
    const second = Promise.withResolvers<string>()
    const save = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const onSubmitted = vi.fn()
    const onError = vi.fn()
    const view = mount({
      schema: z.object({ name: z.string() }), fields: { name: { renderer: 'text' } },
      id: 'first', initialData: { name: 'first' }, submit: save, onSubmitted, onError,
    })
    await submit(view)
    const button = () => view.find<HTMLButtonElement>('button[type="submit"]')!
    expect(button().disabled).toBe(true)
    await view.setProps({ id: 'second', initialData: { name: 'second' } })
    await submit(view)
    expect(save).toHaveBeenCalledTimes(2)
    if (settlement === 'fulfill') first.resolve('first result')
    else first.reject(Object.assign(new Error('first failure'), { postWrite: settlement === 'uncertain' }))
    await flush()
    expect(onSubmitted).not.toHaveBeenCalled()
    expect(onError).not.toHaveBeenCalled()
    expect(button().disabled).toBe(true)
    second.resolve('second result')
    await flush()
    expect(onSubmitted).toHaveBeenCalledExactlyOnceWith({ result: 'second result', values: { name: 'second' } })
    expect(onError).not.toHaveBeenCalled()
    expect(view.exposed().postWriteError).toBeUndefined()
  })

  it('omits hidden controls, retains unrendered schema values, and leaves schema defaults to parsing', async () => {
    const submitResult = vi.fn(async (data: { shown?: string; hidden?: string; retained: string; fallback?: string }) => data)
    const view = mount({
      schema: z.object({
        shown: z.string().optional(),
        hidden: z.string().optional(),
        retained: z.string(),
        fallback: z.string().default('schema default'),
      }),
      fields: {
        shown: { renderer: 'text' },
        hidden: { renderer: 'text', visible: false },
      },
      initialData: { shown: 'visible', hidden: 'secret', retained: 'kept' },
      submit: submitResult,
    })
    await flush()
    expect(view.exposed().draft).toMatchObject({ shown: 'visible', hidden: 'secret', retained: 'kept' })

    await submit(view)

    expect(submitResult).toHaveBeenCalledOnce()
    expect(submitResult).toHaveBeenCalledWith({ shown: 'visible', retained: 'kept', fallback: 'schema default' }, expect.objectContaining({ context: {} }))
  })

  it('renders sections as fieldsets and collapses sections with all hidden fields', async () => {
    const schema = z.object({
      title: z.string(),
      mode: z.string().optional(),
      dueDate: z.string().optional(),
    })
    const defined = defineForm({
      schema,
      fields: {
        title: { renderer: 'text', label: 'Title' },
        mode: { renderer: 'text', label: 'Mode' },
        dueDate: ({ draft }) => ({ renderer: 'text', label: 'Due Date', visible: draft.mode === 'scheduled' }),
      },
      sections: [
        { title: 'Basics', description: 'Primary fields', fields: ['title', 'mode'] },
        { title: 'Scheduling', fields: ['dueDate'] },
      ],
    })
    const view = mount({ ...defined, initialData: { title: 'Pump check', mode: 'manual' }, submit: async () => undefined })
    await flush()

    expect(view.all('fieldset:not([aria-hidden="true"]) > legend').map((node) => node.textContent)).toEqual(['Basics'])
    expect(view.text()).toContain('Primary fields')

    setText(view, 'mode', 'scheduled')
    await flush()

    expect(view.all('fieldset:not([aria-hidden="true"]) > legend').map((node) => node.textContent)).toEqual(['Basics', 'Scheduling'])
  })
})
