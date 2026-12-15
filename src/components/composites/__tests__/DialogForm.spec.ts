import { h, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { FormFields, FormSubmission } from '../../../forms/contracts'
import type { DialogFormCloseContext, DialogFormCloseReason } from '../../../forms/props'
import { defineForm } from '../../../forms/defineForm'
import { WriteRefreshError } from '../../../contracts/results'
import DialogForm from '../DialogForm.vue'
import { toast } from 'vue-sonner'
import { flush, mountCore } from '../../core/__tests__/harness'

const schema = z.object({ name: z.string() })
type Input = z.input<typeof schema>
const fields = { name: { renderer: 'text' } } satisfies FormFields<Input>

type DialogHandle = { submit(): Promise<void>; postWriteError?: unknown }
type DialogSlot = { postWriteError?: unknown; field?: { key: string }; submit(): void; requestClose(reason: DialogFormCloseReason): void }

function mount(props: Record<string, unknown> = {}, slots?: Record<string, (scope: DialogSlot) => unknown>) {
  const open = ref(props.open !== false)
  const dialog = ref<DialogHandle>()
  const submissions: FormSubmission<Input, unknown>[] = []
  const errors: unknown[] = []
  const openUpdates: boolean[] = []
  mountCore({
    render: () => h(DialogForm, {
      schema, fields, submit: async () => 'saved', ...props,
      open: open.value, ref: dialog,
      'onUpdate:open': (value: boolean) => {
        openUpdates.push(value)
        open.value = value
      },
      onSubmitted: (submission: FormSubmission<Input, unknown>) => submissions.push(submission),
      onError: (error: unknown) => errors.push(error),
    }, slots),
  }, {})
  return {
    open, dialog, submissions, errors, openUpdates,
    get submitted() { return submissions.map(({ result }) => result) },
    async show(value: boolean) {
      open.value = value
      await flush(12)
    },
  }
}

const visible = () => document.querySelector('[role="dialog"][data-open]')
const input = () => document.querySelector<HTMLInputElement>('[role="dialog"] input')!

function enterName(value: string) {
  const field = input()
  field.value = value
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

function button(label: string) {
  return [...document.querySelectorAll('button')].find(button =>
    button.textContent?.trim() === label || button.getAttribute('aria-label') === label,
  )!
}

async function click(label: string) {
  button(label).click()
  await flush()
}

afterEach(() => vi.restoreAllMocks())

describe('DialogForm', () => {
  it('forwards a confirmed write result and refresh error once before closing', async () => {
    const result = { id: 'two', name: 'Saved' }
    const failure = new WriteRefreshError('create', 'roles', result, async () => {}, new Error('Refresh failed.'))
    const submit = vi.fn().mockRejectedValue(failure)
    vi.spyOn(toast, 'warning').mockImplementation(() => '')
    const view = mount({ submit, initialData: { name: 'Saved' } })
    await flush()
    await view.dialog.value!.submit()
    await flush()

    expect(submit).toHaveBeenCalledOnce()
    expect(view.submissions).toEqual([{ result, values: { name: 'Saved' }, refreshError: failure }])
    expect(view.errors).toEqual([])
    expect(view.openUpdates).toEqual([false])
    expect(visible()).toBeNull()
  })

  it('uses the submit override and closes after success', async () => {
    const originalSubmit = vi.fn(async () => 'original')
    const effectiveSubmit = vi.fn(async () => 'effective')
    const definition = defineForm({ schema, fields, submit: originalSubmit })
    const view = mount({ ...definition, submit: effectiveSubmit, initialData: { name: 'Ada' } })
    await flush()
    await click('Submit')
    expect(originalSubmit).not.toHaveBeenCalled()
    expect(effectiveSubmit).toHaveBeenCalledOnce()
    expect(effectiveSubmit).toHaveBeenCalledWith({ name: 'Ada' }, expect.objectContaining({ context: {} }))
    expect(view.submitted).toEqual(['effective'])
    expect(view.open.value).toBe(false)
    expect(view.openUpdates).toEqual([false])
    expect(visible()).toBeNull()
  })

  it('guards duplicate close requests while a dirty draft awaits approval', async () => {
    const decision = Promise.withResolvers<boolean>()
    const beforeClose = vi.fn<(_: DialogFormCloseContext) => Promise<boolean>>(() => decision.promise)
    const view = mount({ beforeClose })
    await flush()
    enterName('Ada')

    await click('Cancel')
    expect(beforeClose).toHaveBeenCalledExactlyOnceWith({ reason: 'cancel', dirty: true, submitting: false, validating: false })
    expect(button('Cancel').disabled).toBe(true)
    await click('Close')
    expect(beforeClose).toHaveBeenCalledOnce()

    decision.resolve(true)
    await flush()
    expect(view.openUpdates).toEqual([false])
    expect(visible()).toBeNull()
  })

  it('ignores deferred close approval after reopen and while submitting', async () => {
    const closeDecisions = [Promise.withResolvers<boolean>(), Promise.withResolvers<boolean>()]
    let closeIndex = 0
    const submitDecision = Promise.withResolvers<string>()
    const submit = vi.fn(() => submitDecision.promise)
    const view = mount({ submit, beforeClose: () => closeDecisions[closeIndex++]!.promise, initialData: { name: 'Ada' } })
    await flush()

    await click('Cancel')
    expect(closeIndex).toBe(1)
    await view.show(false)
    await view.show(true)
    closeDecisions[0]!.resolve(true)
    await flush()

    expect(visible()).not.toBeNull()
    expect(view.openUpdates).toEqual([])

    await click('Cancel')
    expect(closeIndex).toBe(2)
    const submitting = view.dialog.value!.submit()
    await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce())
    closeDecisions[1]!.resolve(true)
    await flush()

    expect(visible()).not.toBeNull()
    expect(view.openUpdates).toEqual([])

    submitDecision.resolve('saved')
    await submitting
    await flush()

    expect(view.submitted).toEqual(['saved'])
    expect(view.openUpdates).toEqual([false])
    expect(visible()).toBeNull()
  })

  it('keeps the dialog open on false or rejected close approval and accepts a later request', async () => {
    const beforeClose = vi.fn<(_: DialogFormCloseContext) => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error('Close check failed.'))
      .mockResolvedValueOnce(true)
    const view = mount({ beforeClose })
    await flush()

    await click('Close')
    expect(beforeClose).toHaveBeenCalledExactlyOnceWith({ reason: 'dismiss', dirty: false, submitting: false, validating: false })
    expect(visible()).not.toBeNull()
    expect(view.openUpdates).toEqual([])
    expect(view.errors).toEqual([])

    await click('Close')
    expect(view.errors).toEqual([expect.objectContaining({ message: 'Close check failed.' })])
    expect(view.openUpdates).toEqual([])

    await click('Close')
    expect(view.openUpdates).toEqual([false])
  })

  it.each([false, true])('retains post-write warnings (custom actions=%s)', async custom => {
    const submit = vi.fn(async () => {
      throw Object.assign(new Error('The write may have completed.'), { postWrite: true })
    })
    const view = mount({ submit, initialData: { name: 'Ada' } }, custom ? {
      actions: scope => h('button', { type: 'button', onClick: () => scope.submit() }, scope.postWriteError ? 'Check saved record' : 'Save'),
    } : undefined)
    await flush()
    if (custom) {
      await click('Save')
      await vi.waitFor(() => expect(button('Check saved record')).toBeDefined())
    } else {
      button('Submit').click()
      await view.dialog.value!.submit()
      await flush()
      expect(button('Submit').disabled).toBe(true)
      expect(button('Cancel').disabled).toBe(false)
      expect(document.querySelector('[role="dialog"] [role="alert"]')?.textContent).toContain('Check the record before starting another save.')
    }
    expect(submit).toHaveBeenCalledOnce()
    expect(view.dialog.value!.postWriteError).toMatchObject({ postWrite: true })
    expect(view.errors).toHaveLength(1)
  })

  it('exposes the field and close request to custom slots', async () => {
    const view = mount({}, {
      'input:name': scope => h('span', { 'data-field': scope.field?.key }),
      actions: scope => h('button', { type: 'button', onClick: () => scope.requestClose('cancel') }, 'Custom cancel'),
    })
    await flush()
    expect(document.querySelector('[data-field="name"]')).not.toBeNull()
    await click('Custom cancel')
    expect(view.openUpdates).toEqual([false])
    expect(visible()).toBeNull()
  })

  it('starts closed and recreates defaults and loaded values on every open', async () => {
    let defaults = 0
    let loads = 0
    const view = mount({
      open: false,
      fields: { name: { renderer: 'text', initialValue: () => `default-${++defaults}` } },
      load: async () => ({ name: `loaded-${++loads}` }),
    })
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    await view.show(true)
    expect(input().value).toBe('loaded-1')
    enterName('edited')
    await view.show(false)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    await view.show(true)
    expect(input().value).toBe('loaded-2')
    expect(defaults).toBe(2)
  })

  it('isolates late saves from a reopened dialog session', async () => {
    const first = Promise.withResolvers<string>()
    const second = Promise.withResolvers<string>()
    const submit = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const view = mount({ submit, initialData: { name: 'Ada' }, submitLabel: 'Save', closeOnSubmitted: false })
    await flush()
    await click('Save')
    expect(submit).toHaveBeenCalledOnce()
    await view.show(false)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    await view.show(true)
    await click('Save')
    expect(submit).toHaveBeenCalledTimes(2)
    first.resolve('old result')
    await flush()
    expect(view.submitted).toEqual([])
    expect(visible()).not.toBeNull()
    expect(button('Save').disabled).toBe(true)
    second.resolve('current result')
    await flush()
    expect(view.submitted).toEqual(['current result'])
    expect(visible()).not.toBeNull()
  })
})
