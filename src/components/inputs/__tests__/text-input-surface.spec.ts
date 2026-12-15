import { describe, expect, it } from 'vitest'
import NumberInput from '../NumberInput.vue'
import TextInput from '../TextInput.vue'
import TextareaInput from '../TextareaInput.vue'
import { mountInput } from './harness'

describe('text-like input surfaces', () => {
  it.each([['input', TextInput], ['textarea', TextareaInput]] as const)('puts the authored role on the native %s control', (tag, component) => {
    const { host } = mountInput(component, { model: '', props: { role: 'searchbox' } })
    expect(host.querySelector(tag)?.getAttribute('role')).toBe('searchbox')
    expect(host.querySelectorAll('[role="searchbox"]')).toHaveLength(1)
  })

  it('keeps digits in place while a currency amount is typed', async () => {
    const { find, model, flush } = mountInput(NumberInput, { model: 0, props: { currency: 'IDR', locale: 'id-ID' } })
    const input = find<HTMLInputElement>('input')
    input.focus()
    for (const value of ['4', '40', '400', '4000', '40000']) {
      input.value = value
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await flush()
      expect(input.value).toBe(value)
    }
    expect(model.value).toBe(40000)

    input.blur()
    await flush()
    expect(input.value).toBe('40.000')
  })
})
