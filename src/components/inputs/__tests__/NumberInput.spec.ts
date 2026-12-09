import { describe, expect, it, vi } from 'vitest'
import NumberInput from '../NumberInput.vue'
import { mountInput } from './harness'

describe('NumberInput', () => {
  it('accepts a typed decimal separator and edits the value in the configured locale', async () => {
    const view = mountInput(NumberInput, { model: 42.5, props: { locale: 'de-DE' } })
    try {
      const input = view.host.querySelector('input')!
      input.dispatchEvent(new FocusEvent('focus'))
      await view.flush()
      expect(input.value).toBe('42,5')

      const comma = new InputEvent('beforeinput', { inputType: 'insertText', data: ',', bubbles: true, cancelable: true })
      expect(input.dispatchEvent(comma)).toBe(true)
      input.value = '12,34'
      input.dispatchEvent(new InputEvent('input', { bubbles: true }))
      await view.flush()
      expect(view.model.value).toBe(12.34)
    } finally {
      view.cleanup()
    }
  })

  it('mounts with prefix, currency, and default placeholder without DOM attribute errors or Vue warnings', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const mounted = mountInput(NumberInput, {
      model: 42.5,
      props: {
        label: 'Unit cost',
        currency: 'USD',
        prefix: '$',
        locale: 'en-US',
      },
    })

    try {
      const root = mounted.host.firstElementChild as HTMLElement
      const input = mounted.host.querySelector('input') as HTMLInputElement
      expect(root.hasAttribute('prefix')).toBe(false)
      expect(root.hasAttribute('currency')).toBe(false)
      expect(input.value).toBe('42.5')
      expect(warn).not.toHaveBeenCalled()
      expect(error).not.toHaveBeenCalled()
    } finally {
      mounted.cleanup()
      warn.mockRestore()
      error.mockRestore()
    }
  })
})
