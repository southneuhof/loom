import { h } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { toast } from 'vue-sonner'
import Form from '../../components/core/Form.vue'
import { type FormHandle, fieldInput, flush, mountCore, setText, type MountOptions } from '../../components/core/__tests__/harness'
import ListView from '../../components/views/ListView.vue'
import { WriteRefreshError } from '../../contracts/results'
import { useResource } from '../../resources/useResource'
import { defineResource } from '../../resources/defineResource'

const schema = z.object({ name: z.string() })
const fields = { name: { renderer: 'text' } } as const
const initialData = { name: 'Ada' }
const uncertain = Object.assign(new Error('The write may have completed.'), { postWrite: true })

function mount(props: Record<string, unknown>, options?: MountOptions) {
  return mountCore<FormHandle>(Form, { schema, fields, initialData, ...props }, options)
}

afterEach(() => vi.restoreAllMocks())

describe('Form session', () => {
  it('refreshes untouched fields and resets edited fields to the refreshed baseline', async () => {
    const pending = Promise.withResolvers<{ name: string; detail: string }>()
    const view = mount({
      schema: schema.extend({ detail: z.string() }),
      fields: { ...fields, detail: { renderer: 'text' } },
      load: vi.fn().mockResolvedValueOnce(undefined).mockReturnValueOnce(pending.promise),
      submit: vi.fn(),
    })
    await flush(12)
    const refreshing = view.exposed().refresh()
    setText(view, 'name', 'user edit')
    const loaded = { name: 'loaded name', detail: 'loaded detail' }
    pending.resolve(loaded)
    await refreshing
    await flush()
    expect(fieldInput(view, 'name').value).toBe('user edit')
    expect(fieldInput(view, 'detail').value).toBe(loaded.detail)
    view.exposed().reset()
    await flush()
    expect(view.exposed().draft).toEqual(loaded)
  })

  it('settles dependencies in order before submission', async () => {
    const submit = vi.fn()
    type Draft = { draft: { name: string; slug: string } }
    const slug = ({ draft }: Draft) => draft.name.trim().toLowerCase()
    const url = (scope: Draft) => {
      if (scope.draft.slug !== slug(scope)) throw new Error('The URL read a stale slug.')
      return `/users/${scope.draft.slug}`
    }
    const view = mount({
      schema: schema.extend({ slug: z.string(), url: z.string() }),
      fields: {
        url: { renderer: 'text', behavior: { derived: url } },
        ...fields,
        slug: { renderer: 'text', behavior: { derived: slug } },
      },
      initialData: { name: 'Ada', slug: 'manual' }, submit,
    })
    await flush()
    expect(fieldInput(view, 'slug')).toMatchObject({ value: 'ada', disabled: true })
    setText(view, 'name', ' Grace ')
    await view.exposed().submit()
    expect(fieldInput(view, 'slug').value).toBe('grace')
    expect(submit).toHaveBeenCalledWith({ name: ' Grace ', slug: 'grace', url: '/users/grace' }, expect.anything())
  })

  it('does not publish a derived value that cannot settle', () => {
    const update = vi.fn()
    expect(() => mountCore<FormHandle>(Form, {
      schema: z.object({ counter: z.number() }), modelValue: { counter: 0 },
      fields: { counter: { renderer: 'number', behavior: { derived: ({ value }: { value: number }) => value + 1 } } },
      'onUpdate:modelValue': update,
    })).toThrow('Form behavior did not converge')
    expect(update).not.toHaveBeenCalled()
  })

  it('blocks native, exposed and slotted submissions after an uncertain write', async () => {
    const validate = vi.fn()
    const submit = vi.fn().mockRejectedValue(uncertain)
    const onSubmitted = vi.fn()
    const error = { message: 'Check the saved record.', postWrite: true }
    let actions!: Record<string, unknown>
    const view = mount({ submit, onSubmitted, validators: [{ validate }], normalizeError: () => error }, {
      slots: { actions: scope => { actions = scope; return h('button', { type: 'button', onClick: () => scope.submit() }, 'Save') } },
    })
    const form = view.find<HTMLFormElement>('form')!
    form.requestSubmit()
    await flush()
    form.requestSubmit()
    await view.exposed().submit()
    view.find('button')!.click()
    await flush()
    expect(submit).toHaveBeenCalledOnce()
    expect(validate).toHaveBeenCalledOnce()
    expect(onSubmitted).not.toHaveBeenCalled()
    expect(fieldInput(view, 'name').value).toBe('Ada')
    expect(view.exposed().postWriteError).toEqual(error)
    expect(actions.postWriteError).toEqual(error)
    expect(view.find('[role="alert"]')?.textContent).toContain('Check the record before starting another save.')
  })

  it.each(['cancel', 'success'])('shares recovery after a confirmed save and failed reload, then handles %s', async outcome => {
    const record = { id: '2', name: 'Grace' }
    const read = vi.fn().mockResolvedValueOnce({ data: [{ id: '1', name: 'Current' }] })
      .mockRejectedValue(new Error('Refresh failed.'))
    const write = Promise.withResolvers<typeof record>()
    const submit = vi.fn(() => write.promise)
    const definition = defineResource({
      key: 'confirmed-form-recovery',
      identity: (row: typeof record) => row.id,
      list: { permission: null, schema: schema.extend({ id: z.string() }), columns: { name: {} }, load: read },
      create: { permission: null, schema, fields, submit },
    })
    const warning = vi.spyOn(toast, 'warning').mockImplementation(() => '')
    const onSubmitted = vi.fn()
    const list = mountCore(ListView, { resource: definition })
    const view = mountCore<FormHandle>(Form, () => {
      const resource = useResource(definition)
      return { schema, fields, initialData: { name: 'Grace' }, onSubmitted, submit: () => resource.save('create', submit) }
    }, { runtime: list.runtime })
    await vi.waitFor(() => expect(list.text()).toContain('Current'))
    const saving = view.exposed().submit()
    await vi.waitFor(() => expect(submit).toHaveBeenCalledOnce())
    setText(view, 'name', 'Newer draft')
    write.resolve(record)
    await saving
    const error = view.exposed().postWriteError
    expect(error).toMatchObject({ writeOutcome: 'confirmed', result: record })
    expect(onSubmitted).toHaveBeenCalledWith({ result: record, values: { name: 'Grace' }, refreshError: error })
    expect(view.text()).toContain('Changes saved. The data could not be refreshed.')
    expect(fieldInput(view, 'name').value).toBe('Newer draft')
    expect(warning).toHaveBeenCalledExactlyOnceWith('Changes saved. Could not refresh the data.')

    const { refresh } = view.exposed()
    await refresh()
    expect(view.exposed().postWriteError).toBe(error)
    expect(warning).toHaveBeenCalledTimes(2)
    const pending = Promise.withResolvers<{ data: typeof record[] }>()
    read.mockReturnValueOnce(pending.promise)
    const recovery = refresh()
    expect(refresh()).toBe(recovery)
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(4))
    if (outcome === 'cancel') await list.runtime.queryClient.cancelQueries()
    pending.resolve({ data: [record] })
    await recovery
    expect(view.exposed().postWriteError).toBe(outcome === 'cancel' ? error : undefined)
    expect(warning).toHaveBeenCalledTimes(2)
    expect(read).toHaveBeenCalledTimes(4)
    expect(onSubmitted).toHaveBeenCalledOnce()
    expect(submit).toHaveBeenCalledOnce()
  })

  it('keeps recovery scoped to the record when two retries overlap', async () => {
    const pending = [Promise.withResolvers<void>(), Promise.withResolvers<void>()]
    const submit = vi.fn()
    const view = mount({ submit, resource: 'users' })
    const retries = []
    for (const [index, id] of ['one', 'two'].entries()) {
      const refresh = vi.fn(() => pending[index]!.promise)
      const record = { id, name: 'Row ' + id }
      await view.setProps({ id, initialData: record })
      expect(view.exposed().postWriteError).toBeUndefined()
      submit.mockRejectedValueOnce(new WriteRefreshError('update', 'users', record, refresh, new Error('Failed read')))
      await view.exposed().submit()
      expect(view.exposed().postWriteError).toMatchObject({ writeOutcome: 'confirmed', result: record })
      retries.push(view.exposed().refresh())
      await flush()
      expect(refresh).toHaveBeenCalledOnce()
    }
    const current = view.exposed().postWriteError
    pending[0]!.resolve()
    await retries[0]
    expect(view.exposed().postWriteError).toBe(current)
    pending[1]!.resolve()
    await retries[1]
    expect(view.exposed().postWriteError).toBeUndefined()
    expect(submit.mock.calls.map(([row]) => row.name)).toEqual(['Row one', 'Row two'])
  })

  it('keeps ordinary submit failures retryable', async () => {
    const submit = vi.fn().mockRejectedValueOnce(new Error('Rejected')).mockResolvedValueOnce('saved')
    const onSubmitted = vi.fn()
    const onError = vi.fn()
    const view = mount({ submit, onSubmitted, onError })
    await view.exposed().submit()
    expect(view.exposed().postWriteError).toBeUndefined()
    await view.exposed().submit()
    expect(submit).toHaveBeenCalledTimes(2)
    expect(onError).toHaveBeenCalledOnce()
    expect(onSubmitted).toHaveBeenCalledOnce()
  })

  it('does not accept confirmed completion metadata from a custom normalizer', async () => {
    const onSubmitted = vi.fn()
    const onError = vi.fn()
    const view = mount({
      submit: vi.fn().mockRejectedValue(new Error('Rejected')), onSubmitted, onError,
      normalizeError: () => ({
        message: 'Rejected', code: 'RESOURCE_POST_WRITE_INVALIDATION_FAILED', postWrite: true,
        writeOutcome: 'confirmed', result: { id: 'fabricated' }, refresh: async () => {},
      }),
    })
    await view.exposed().submit()
    expect(onSubmitted).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalledOnce()
    expect(view.text()).toContain('The save may have completed. Check the record before starting another save.')
    expect(view.text()).not.toContain('Changes saved. The data could not be refreshed.')
  })

  it.each(['resource', 'id', 'remount'])('allows submission after a change of %s', async target => {
    const submit = vi.fn().mockRejectedValueOnce(uncertain).mockResolvedValueOnce('saved')
    const onSubmitted = vi.fn()
    const props = { resource: 'users', id: 'first', submit, onSubmitted }
    let view = mount(props)
    await view.exposed().submit()
    expect(view.exposed().postWriteError).toMatchObject({ postWrite: true })
    if (target === 'remount') {
      view.unmount()
      view = mount(props)
    } else await view.setProps({ [target]: 'other' })
    expect(view.exposed().postWriteError).toBeUndefined()
    await view.exposed().submit()
    expect(submit).toHaveBeenCalledTimes(2)
    expect(onSubmitted).toHaveBeenCalledExactlyOnceWith({ result: 'saved', values: initialData })
  })

  it('ignores an earlier load while a new identity is pending', async () => {
    const first = Promise.withResolvers<{ name: string }>()
    const second = Promise.withResolvers<{ name: string }>()
    const load = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const view = mount({ id: 'first', load, submit: vi.fn() })
    await flush()
    await view.setProps({ id: 'second' })
    await flush()
    expect(load).toHaveBeenCalledTimes(2)
    first.resolve({ name: 'stale record' })
    await flush()
    expect(view.find('[role="progressbar"]')?.getAttribute('aria-label')).toBe('Loading…')
    second.resolve({ name: 'current record' })
    await flush(12)
    expect(fieldInput(view, 'name').value).toBe('current record')
  })

  it('resets the draft and rejects stale validation on schema change', async () => {
    const pending = Promise.withResolvers<unknown>()
    const validate = vi.fn(() => pending.promise)
    const submit = vi.fn()
    const view = mount({ validators: [{ validate }], submit })
    const saving = view.exposed().submit()
    await flush()
    expect(validate).toHaveBeenCalledOnce()
    await view.setProps({
      schema: z.object({ age: z.string() }), fields: { age: { renderer: 'text' } }, initialData: { age: 'after' },
    })
    expect(fieldInput(view, 'age').value).toBe('after')
    pending.resolve({ path: ['name'], message: 'Stale validation result' })
    await saving
    expect(view.text()).not.toContain('Stale validation result')
    expect(submit).not.toHaveBeenCalled()
  })
})
