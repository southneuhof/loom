import { h, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { mountCore } from '../../core/__tests__/harness'
import CheckboxInput from '../CheckboxInput.vue'
import ColorInput from '../ColorInput.vue'
import IconSelectInput from '../IconSelectInput.vue'
import SelectInput from '../SelectInput.vue'
import SwitchInput from '../SwitchInput.vue'
import TagInput from '../TagInput.vue'
import '../../../test/tailwind.browser.css'

type SelectValue = Record<string, unknown> | Record<string, unknown>[] | null

function mountSelect(searchable: boolean, multi: boolean, initial: SelectValue) {
  const model = ref(initial)
  const submitted = vi.fn()
  const { host } = mountCore({
    render: () => h('form', { onSubmit: (e: SubmitEvent) => { e.preventDefault(); submitted() } }, [
      h(SelectInput, {
        searchable, multi, 'aria-label': 'Item',
        data: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }],
        modelValue: model.value,
        'onUpdate:modelValue': (v: SelectValue | undefined) => { model.value = v ?? null },
      }),
    ]),
  }, {})
  host.style.cssText = 'position: absolute; left: 100px; top: 120px; width: 300px;'
  return { model, submitted }
}

describe('SelectInput browser behavior', () => {
  it('aligns combobox popup under field, blocks form Enter, and restores focus on Escape', async () => {
    const { model, submitted } = mountSelect(true, false, null)
    const input = page.getByRole('combobox', { name: 'Item' })
    const list = page.getByRole('listbox')
    await input.fill('no match')
    await userEvent.keyboard('{Enter}')
    expect(submitted).not.toHaveBeenCalled()

    await input.fill('two')
    await list.getByRole('option', { name: 'Two' }).click()
    expect(model.value).toBe('two')

    await page.getByRole('button', { name: 'Show options' }).click()
    const field = input.element().closest('[data-slot="combobox-anchor"]')!.getBoundingClientRect()
    await vi.waitFor(() => {
      const menu = list.element().getBoundingClientRect()
      expect(Math.abs(menu.left - field.left)).toBeLessThan(2)
      expect(menu.top).toBeGreaterThan(field.bottom)
    })

    mountSelect(false, true, [])
    const trigger = page.getByRole('combobox', { name: 'Item' }).last()
    await trigger.click()
    await userEvent.keyboard('{Escape}')
    await expect.element(trigger).toHaveFocus()
  })

  it('integrates M3 labels and errors across SelectInput, SwitchInput, CheckboxInput, TagInput, ColorInput, and IconSelectInput', async () => {
    const { host } = mountCore({
      render: () => h('div', { class: 'flex flex-col gap-4' }, [
        h(SelectInput, {
          searchable: true, label: 'Category', helperMessage: 'Pick one.', error: 'Category is required.',
          data: [{ id: 'a', name: 'Alpha' }], modelValue: null,
        }),
        h(SelectInput, {
          searchable: false, label: 'Priority', helperMessage: 'Pick priority.',
          data: [{ id: 'p1', name: 'High' }], modelValue: 'p1',
        }),
        h(SwitchInput, { label: 'Active', description: 'Enable access.', modelValue: true }),
        h(CheckboxInput, { label: 'Accept terms', modelValue: false }),
        h(TagInput, { label: 'Tags', helperMessage: 'Comma separated.', modelValue: ['urgent'] }),
        h(ColorInput, { label: 'Accent', modelValue: '#336699FF' }),
        h(IconSelectInput, { label: 'Icon', modelValue: 'ri-home-line' }),
      ]),
    }, {})

    const comboField = host.querySelector<HTMLElement>('[data-slot="combobox-field"]')!
    expect(comboField.dataset.variant).toBe('outlined')
    expect(comboField.querySelector('[data-slot="combobox-label-field"]')?.textContent).toBe('Category')
    expect(comboField.querySelector('[role="alert"]')?.textContent).toBe('Category is required.')

    const selectField = host.querySelector<HTMLElement>('[data-slot="select-field"]')!
    expect(selectField.dataset.variant).toBe('outlined')
    expect(selectField.querySelector('[data-slot="select-label-field"]')?.textContent).toBe('Priority')
    expect(selectField.querySelector('[data-slot="select-supporting"]')?.textContent).toBe('Pick priority.')

    const switchField = host.querySelector<HTMLElement>('[data-slot="switch-field"]')!
    expect(switchField.querySelector('[data-slot="switch-label"]')?.textContent).toContain('Active')
    expect(switchField.querySelector('[data-slot="switch-label"]')?.textContent).toContain('Enable access.')

    const checkboxField = host.querySelector<HTMLElement>('[data-slot="checkbox-field"]')!
    expect(checkboxField.querySelector('[data-slot="checkbox-label"]')?.textContent).toContain('Accept terms')

    const textLabels = [...host.querySelectorAll<HTMLElement>('[data-slot="text-field-label"]')].map((el) => el.textContent)
    expect(textLabels).toEqual(['Tags', 'Accent', 'Icon'])
  })
})
