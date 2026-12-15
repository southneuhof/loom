import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { z } from 'zod'
import Form from '../../components/core/Form.vue'
import { type FormHandle, flush, mountCore, fieldInput, setText } from '../../components/core/__tests__/harness'

const schema = z.object({ name: z.string(), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })
const binding = {
  keys: ['latitude', 'longitude'],
  read: ({ latitude, longitude }: { latitude?: number | null; longitude?: number | null }) => (latitude == null || longitude == null ? null : `${latitude},${longitude}`),
  write: (value: string) => {
    const [latitude, longitude] = value.split(',').map(Number)
    return { latitude, longitude }
  },
}
const fields = { name: { renderer: 'text' }, position: { renderer: 'text', binding } }

const initialData = { name: 'Harbor', latitude: 0, longitude: 0 }

describe('form field bindings', () => {
  it('loads a flat record, updates both keys once, submits flat values, and resets', async () => {
    const submit = vi.fn(async (values: z.output<typeof schema>) => values)
    const model = vi.fn()
    const view = mountCore<FormHandle>(Form, { schema, fields, modelValue: initialData, 'onUpdate:modelValue': model, submit })
    await flush()
    expect(fieldInput(view, 'position').value).toBe('0,0')
    setText(view, 'position', '-6,111')
    await flush()
    expect(model.mock.calls).toEqual([[{ name: 'Harbor', latitude: -6, longitude: 111 }]])
    await view.exposed().submit()
    expect(submit).toHaveBeenCalledWith({ name: 'Harbor', latitude: -6, longitude: 111 }, expect.objectContaining({ context: {} }))
    view.exposed().reset()
    await flush()
    expect(fieldInput(view, 'position').value).toBe('0,0')
  })

  it('clears a server issue on a bound key when its control changes', async () => {
    const view = mountCore<FormHandle>(Form, {
      schema,
      fields,
      initialData,
      submit: () => Promise.reject(new Error('Rejected')),
      normalizeError: () => ({ message: 'Rejected', issues: [{ path: ['latitude'], message: 'Position is unavailable' }] }),
    })
    await flush()
    await view.exposed().submit()
    await flush()
    expect(view.text()).toContain('Position is unavailable')
    setText(view, 'position', '1,2')
    await flush()
    expect(view.text()).not.toContain('Position is unavailable')
  })

  it('shows coordinate errors on the bound field and retains edits during a late load', async () => {
    const loaded = Promise.withResolvers<{ name: string; latitude: number; longitude: number }>()
    const view = mountCore<FormHandle>(Form, {
      schema,
      fields,
      initialData,
      load: vi.fn().mockReturnValueOnce(undefined).mockReturnValue(loaded.promise),
      submit: vi.fn(),
    })
    await flush(12)
    const refreshing = view.exposed().refresh()
    setText(view, 'position', '91,111')
    await flush()
    loaded.resolve({ name: 'Loaded', latitude: 1, longitude: 2 })
    await refreshing
    await flush()
    expect(fieldInput(view, 'position').value).toBe('91,111')
    await view.exposed().submit()
    await flush()
    expect(fieldInput(view, 'position').getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(fieldInput(view, 'position'))
  })

  it.each([false, true])('clears all bound keys and lets the schema decide if null is valid: %s', async (nullable) => {
    const coordinate = nullable ? z.number().nullable() : z.number()
    const submit = vi.fn()
    const update = vi.fn()
    const view = mountCore<FormHandle>(
      Form,
      {
        schema: z.object({ name: z.string(), latitude: coordinate, longitude: coordinate }),
        fields,
        modelValue: { name: 'Harbor', latitude: -6, longitude: 111 },
        'onUpdate:modelValue': update,
        submit,
      },
      { slots: { 'input:position': (scope) => h('button', { type: 'button', onClick: () => (scope.setValue as (value: null) => void)(null) }, 'Clear') } }
    )
    await flush()
    view.find<HTMLButtonElement>('button')!.click()
    await flush()
    expect(update.mock.calls).toEqual([[{ name: 'Harbor', latitude: null, longitude: null }]])
    await view.exposed().submit()
    if (nullable) expect(submit).toHaveBeenCalledWith({ name: 'Harbor', latitude: null, longitude: null }, expect.objectContaining({ context: {} }))
    else {
      expect(submit).not.toHaveBeenCalled()
      expect(view.all('[role="alert"]')).toHaveLength(1)
    }
  })

  it('rejects an incomplete binding write without changing the draft', async () => {
    const update = vi.fn()
    const slot = vi.fn((_scope: { setValue: (value: string) => void }) => h('span', 'Position'))
    const view = mountCore<FormHandle>(Form, {
      schema,
      fields: { ...fields, position: { renderer: 'text', binding: { ...binding, write: () => ({ latitude: 1 }) } } },
      modelValue: initialData,
      'onUpdate:modelValue': update,
    }, { slots: { 'input:position': slot } })
    await flush()
    const { setValue } = slot.mock.calls.at(-1)![0]
    expect(() => setValue('1,2')).toThrow('FORM_BINDING_WRITE')
    expect(update).not.toHaveBeenCalled()
    expect(view.exposed().draft).toEqual(initialData)
  })

  it('rejects a derived cycle through bound draft keys', () => {
    type Draft = Record<string, string | null>
    const field = (key: string, dependency: string) => ({
      renderer: 'text',
      binding: {
        keys: [key],
        read: (draft: Draft) => draft[key],
        write: (value: string) => ({ [key]: value }),
      },
      behavior: { derived: ({ draft }: { draft: Draft }) => draft[dependency] ?? '' },
    })
    expect(() => mountCore<FormHandle>(Form, {
      schema: z.object({ left: z.string(), right: z.string() }),
      modelValue: { left: 'same', right: 'same' },
      fields: { leftInput: field('left', 'right'), rightInput: field('right', 'left') },
    })).toThrow('Form behavior value-effect cycle')
  })

  it.each([
    { ...fields, latitude: () => ({ renderer: 'number' }) },
    { ...fields, other: () => ({ renderer: 'text', binding }) },
  ])('rejects overlapping writers from a field resolver', (overlapping) => {
    expect(() => mountCore<FormHandle>(Form, { schema, fields: overlapping, modelValue: {} })).toThrow('FORM_BINDING_OVERLAP')
  })
})
