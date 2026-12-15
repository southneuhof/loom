import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { RouterView } from 'vue-router'
import { z } from 'zod'
import type { FormExposed } from '../../../forms/contracts'
import type { AfterSubmitContext } from '../contracts'
import FormView from '../FormView.vue'
import Form from '../../core/Form.vue'
import { type FormHandle, flush, mountCore, setText } from '../../core/__tests__/harness'
import { asset, selectFiles, testAssetAdapter } from '../../inputs/__tests__/harness'
import type { AssetValue } from '../../../assets/contracts'

describe('FormView', () => {
  const form = {
    schema: z.object({ name: z.string() }),
    fields: { name: { label: 'Nama', renderer: 'text' } },
  }
  const formProps = (submit = async (): Promise<unknown> => ({ id: '1' })) => ({
    ...form, initialData: { name: 'Admin' }, submit,
  })
  function controls(view: ReturnType<typeof mountCore>) {
    return {
      cancel: view.find<HTMLButtonElement>('.is-form-view-controls button[type="button"]')!,
      submit: view.find<HTMLButtonElement>('.is-form-view-controls button[type="submit"]')!,
    }
  }
  async function submitForm(view: ReturnType<typeof mountCore>) {
    view.find('form')!.dispatchEvent(new Event('submit'))
    await flush()
  }

  it('shows Save only when the nested Form has a submit handler', async () => {
    const model = { ...form, modelValue: { name: 'Admin' } }
    const direct = mountCore(Form, model)
    const view = mountCore(FormView, { form: model })
    await flush()
    expect(direct.find('button[type="submit"]')).toBeNull()
    expect(controls(view).submit).toBeNull()
    expect(controls(view).cancel.textContent).toContain('Cancel')
  })

  it('exposes the managed Form state and methods through the parent ref', async () => {
    const load = vi.fn(async () => ({ name: 'Loaded role' }))
    const pending = Promise.withResolvers<{ id: number }>()
    const submit = vi.fn(() => pending.promise)
    const onSubmitted = vi.fn()
    const view = mountCore(FormView, {
      form: { ...form, load, submit, submitLabel: 'Save role', submittingLabel: 'Saving role' },
      onSubmitted, successMessage: false,
    })
    const exposed = view.exposed() as FormExposed<{ name: string }, { name: string }, { id: number }>
    await flush()

    expect(load).toHaveBeenCalledOnce()
    expect(exposed).toMatchObject({
      draft: { name: 'Loaded role' }, dirty: false, submitting: false, validating: false, inputPending: false,
    })
    expect(controls(view).submit.textContent).toBe('Save role')

    setText(view, 'name', 'Updated role')
    await flush()
    expect(exposed.draft).toEqual({ name: 'Updated role' })
    expect(exposed.dirty).toBe(true)

    expect(await exposed.validate()).toEqual({ success: true, data: { name: 'Updated role' } })

    const submitting = exposed.submit()
    await flush()
    expect(exposed.submitting).toBe(true)
    expect(exposed.submitPending).toBe(true)
    expect(controls(view).submit.textContent).toBe('Saving role')
    expect(controls(view).submit.disabled).toBe(true)
    expect(controls(view).cancel.disabled).toBe(true)
    pending.resolve({ id: 1 })
    await submitting
    expect(submit.mock.calls[0]?.[0]).toEqual({ name: 'Updated role' })
    expect(onSubmitted).toHaveBeenCalledExactlyOnceWith({ result: { id: 1 }, values: { name: 'Updated role' } })
    expect(exposed.submitting).toBe(false)

    exposed.reset()
    await flush()
    expect(exposed.draft).toEqual({ name: 'Loaded role' })
    expect(exposed.dirty).toBe(false)
    await exposed.refresh()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('blocks FormView saves and keeps Cancel available after a post-write failure', async () => {
    const submit = vi.fn().mockRejectedValue(Object.assign(new Error('Write unconfirmed'), { postWrite: true }))
    const view = mountCore<FormHandle>(FormView, { form: formProps(submit) })
    await submitForm(view)

    const { cancel, submit: save } = controls(view)
    expect(save.disabled).toBe(true)
    expect(cancel.disabled).toBe(false)
    expect(cancel.textContent).toContain('Cancel')
    expect(view.find('[role="alert"]')?.textContent).toContain('Check the record before starting another save.')
    expect(view.exposed().postWriteError).toMatchObject({ postWrite: true })
    await view.exposed().submit()
    expect(submit).toHaveBeenCalledOnce()
  })

  it('disables FormView submit while an input operation is pending and keeps cancel enabled', async () => {
    const first = Promise.withResolvers<AssetValue>()
    const view = mountCore(FormView, {
      form: {
        schema: z.object({ files: z.array(z.custom<AssetValue>()) }),
        fields: { files: { label: 'Files', renderer: 'file', props: { multi: true } } },
        initialData: { files: [] },
        submit: async () => undefined,
      },
    }, { adapters: { assets: { ...testAssetAdapter, upload: () => first.promise } } })
    await flush()

    selectFiles(view.host, new File(['first'], 'first.pdf', { type: 'application/pdf' }))
    await flush()

    const { submit, cancel } = controls(view)
    expect(submit.disabled).toBe(true)
    expect(cancel.disabled).toBe(false)

    first.resolve(asset('first.pdf'))
    await flush()
    expect(submit.disabled).toBe(false)
    expect(cancel.disabled).toBe(false)
  })

  it('renders page slots and lets body and header replace their defaults', async () => {
    const view = mountCore(FormView, { title: 'Create Role', form: formProps() }, {
      slots: {
        header: () => h('h2', { 'data-header-slot': '' }, 'Header khusus'),
        body: () => h('p', { 'data-body-slot': '' }, 'Badan khusus'),
        controls: () => h('button', { 'data-controls-slot': '' }, 'Bantuan'),
        footer: () => h('button', { 'data-footer-slot': '' }, 'Kembali'),
      },
    })
    await flush()

    expect(view.find('[data-header-slot]')).not.toBeNull()
    expect(view.find('[data-body-slot]')).not.toBeNull()
    expect(view.find('header [data-controls-slot]')).not.toBeNull()
    expect(view.find('[data-footer-slot]')).not.toBeNull()
    expect(view.find('h1')).toBeNull()
    expect(view.find('form')).toBeNull()
  })

  it('forwards the Form actions scope through the standard actions slot', async () => {
    const pending = Promise.withResolvers<{ id: number }>()
    const scopes: Array<Record<string, unknown>> = []
    const view = mountCore(FormView, { form: formProps(async () => pending.promise) }, {
      slots: {
        actions: (scope) => {
          scopes.push(scope)
          return h('button', { type: 'submit', 'data-form-actions-slot': '' }, 'Save custom')
        },
      },
    })
    await flush()

    const initialScope = scopes.at(-1)!
    expect(initialScope).toEqual(expect.objectContaining({
      submit: expect.any(Function),
      reset: expect.any(Function),
      submitting: false,
      submitPending: false,
      validating: false,
      dirty: false,
      inputPending: false,
    }))
    expect(view.find('[data-form-actions-slot]')).not.toBeNull()
    expect(view.find('.is-form-view-controls')).toBeNull()

    view.find<HTMLButtonElement>('[data-form-actions-slot]')!.click()
    await flush()
    expect(scopes.at(-1)).toEqual(expect.objectContaining({ submitting: true, submitPending: true }))
    pending.resolve({ id: 1 })
    await flush()
  })

  it('guards dirty route exits and native unload, preserving edits when staying', async () => {
    const view = mountCore(RouterView, {})
    const { router } = view
    router.addRoute({ path: '/form', component: FormView, props: { form: formProps() } })
    router.addRoute({ path: '/other', component: { render: () => h('p', 'Other page') } })
    await router.push('/other')
    await router.push('/form')
    await flush()
    const canLeave = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    expect(canLeave()).toBe(true)
    setText(view, 'name', 'Editor')
    await flush()
    expect(canLeave()).toBe(false)

    async function choose(choice: string) {
      let button: HTMLButtonElement | undefined
      await vi.waitFor(() => {
        const dialog = document.querySelector('[role="dialog"]')
        expect(dialog?.textContent).toContain('Discard unsaved changes?')
        button = [...dialog!.querySelectorAll('button')].find(button => button.textContent === choice)
        expect(button).toBeDefined()
      })
      button!.click()
    }
    const navigation = router.push('/other')
    await choose('Stay')
    await navigation
    expect(router.currentRoute.value.path).toBe('/form')
    expect(view.find<HTMLInputElement>('input')!.value).toBe('Editor')
    controls(view).cancel.click()
    await choose('Discard changes')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/other'))
  })

  it('waits for the submit effect before it opens the default destination', async () => {
    const done = Promise.withResolvers<void>()
    const view = mountCore(FormView, {
      form: formProps(),
      defaultTo: (record: { id: string }) => `/records/${record.id}`,
      afterSubmit: () => done.promise,
    })
    await view.router.isReady()
    await submitForm(view)
    expect(view.router.currentRoute.value.path).toBe('/')
    done.resolve()
    await vi.waitFor(() => expect(view.router.currentRoute.value.path).toBe('/records/1'))
  })

  it.each([
    ['navigate', '/custom'],
    ['prevent', '/'],
    ['ignore return value', '/default'],
  ])('lets afterSubmit control navigation via %s', async (action, path) => {
    const view = mountCore(FormView, {
      form: formProps(),
      defaultTo: '/default',
      afterSubmit: ({ navigate, preventDefaultNavigation }: AfterSubmitContext<unknown>) => {
        if (action === 'navigate') return navigate('/custom')
        if (action === 'prevent') return preventDefaultNavigation()
        return '/ignored'
      },
    })
    await view.router.isReady()
    const replace = vi.spyOn(view.router, 'replace')
    await submitForm(view)
    await vi.waitFor(() => expect(view.router.currentRoute.value.path).toBe(path))
    expect(replace).toHaveBeenCalledTimes(action === 'prevent' ? 0 : 1)
  })

  it.each(['effect', 'destination'])('retains a successful submit on %s failure', async phase => {
    const submitted = vi.fn()
    const fail = () => { throw new Error(phase) }
    const view = mountCore(FormView, {
      form: formProps(), onSubmitted: submitted,
      defaultTo: phase === 'destination' ? fail : '/default',
      afterSubmit: phase === 'effect' ? fail : undefined,
    })
    const replace = vi.spyOn(view.router, 'replace')
    await submitForm(view)
    expect(submitted).toHaveBeenCalledOnce()
    expect(replace).not.toHaveBeenCalled()
    expect(view.find('form')).not.toBeNull()
    expect(view.text()).not.toContain('The form could not be submitted.')
  })
})
