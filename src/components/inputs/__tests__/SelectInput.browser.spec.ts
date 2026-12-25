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

type SelectValue = string | Record<string, unknown> | Record<string, unknown>[] | null

function mountSelect(searchable: boolean, multi: boolean, initial: SelectValue, props: Partial<InstanceType<typeof SelectInput>['$props']> = {}) {
  const model = ref(initial)
  const submitted = vi.fn()
  const { host } = mountCore({
    render: () => h('form', { onSubmit: (e: SubmitEvent) => { e.preventDefault(); submitted() } }, [
      h(SelectInput, {
        searchable, multi, label: 'Item', ...props,
        data: [{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }],
        modelValue: model.value,
        'onUpdate:modelValue': (v: SelectValue | undefined) => { model.value = v ?? null },
      }),
      h('button', { type: 'submit' }, 'Save'),
      h('p', { id: 'extra-description' }, 'Choose an inventory item.'),
    ]),
  }, {})
  host.style.cssText = 'position: absolute; left: 100px; top: 120px; width: 300px;'
  return { host, model, submitted }
}

describe('SelectInput browser behavior', () => {
  it('filters and selects by keyboard and pointer without submitting its form', async () => {
    const { model, submitted } = mountSelect(true, false, null)
    const input = page.getByRole('combobox', { name: 'Item' })
    const list = page.getByRole('listbox')
    const trigger = page.getByRole('button', { name: 'Show options' })
    await input.fill('no match')
    await expect.element(list.getByRole('option', { name: 'One' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Enter}')
    expect(submitted).not.toHaveBeenCalled()

    await input.fill('two')
    await expect.element(list.getByRole('option', { name: 'Two' })).toBeVisible()
    await expect.element(list.getByRole('option', { name: 'One' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Enter}')
    await expect.element(input).toHaveValue('Two')
    expect(model.value).toBe('two')

    await trigger.click()
    await list.getByRole('option', { name: 'One' }).click()
    expect(model.value).toBe('one')
    await page.getByRole('button', { name: 'Clear selection' }).click()
    expect(model.value).toBeNull()
    await expect.element(input).toHaveValue('')
    await expect.element(trigger).toBeVisible()
    expect(submitted).not.toHaveBeenCalled()
    await page.getByRole('button', { name: 'Save' }).click()
    expect(submitted).toHaveBeenCalledOnce()
  })

  it('opens and closes the read-only field by label, input, and keyboard', async () => {
    const { model, submitted } = mountSelect(false, false, null)
    const input = page.getByRole('combobox', { name: 'Item' })
    const list = page.getByRole('listbox')
    const trigger = page.getByRole('button', { name: 'Show options' })
    const field = input.element().closest('[data-slot="text-field-container"]')!
    const arrow = trigger.element().querySelector('svg')!.parentElement!

    await userEvent.tab()
    await expect.element(input).toHaveFocus()
    await vi.waitFor(() => {
      expect(getComputedStyle(field).outlineWidth).toBe('3px')
      expect(getComputedStyle(field).outlineOffset).toBe('-3px')
    })
    await userEvent.keyboard('{ArrowDown}')
    await expect.element(list).toBeVisible()
    expect(input.element().getAttribute('aria-controls')).toBe(list.element().id)
    await vi.waitFor(() => {
      expect(input.element().getAttribute('aria-activedescendant')).toBe(list.getByRole('option', { name: 'One' }).element().id)
      expect(getComputedStyle(field).outlineStyle).toBe('none')
      expect(getComputedStyle(arrow).rotate).toBe('180deg')
    })
    await userEvent.keyboard('{Enter}')
    await expect.element(input).toHaveValue('One')
    expect(model.value).toBe('one')
    expect(submitted).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(getComputedStyle(arrow).rotate).toBe('0deg'))

    await userEvent.keyboard('x')
    await expect.element(input).toHaveValue('One')
    await userEvent.keyboard(' ')
    await expect.element(list).toBeVisible()
    await userEvent.keyboard(' ')
    await expect.element(input).toHaveAttribute('aria-expanded', 'false')
    const container = page.elementLocator(field)
    await container.click({ position: { x: 22, y: 26 } })
    await expect.element(list).toBeVisible()
    await container.click({ position: { x: 22, y: 16 } })
    await expect.element(input).toHaveAttribute('aria-expanded', 'false')
    await input.click()
    await expect.element(list).toBeVisible()
    await input.click()
    await expect.element(input).toHaveAttribute('aria-expanded', 'false')
    await input.click()
    await list.getByRole('option', { name: 'Two' }).click()
    await expect.element(input).toHaveValue('Two')
    await trigger.click()
    await expect.element(list).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(input).toHaveAttribute('aria-expanded', 'false')
    await expect.element(input).toHaveFocus()
  })

  it.each([true, false])('keeps multi-select open while toggling options (searchable %s)', async (searchable) => {
    const { model } = mountSelect(searchable, true, [])
    const input = page.getByRole('combobox', { name: 'Item' })
    const list = page.getByRole('listbox')
    await input.click()
    const one = list.getByRole('option', { name: 'One' })
    const two = list.getByRole('option', { name: 'Two' })
    await one.click()
    await two.click()
    await expect.element(one).toHaveAttribute('aria-selected', 'true')
    await expect.element(two).toHaveAttribute('aria-selected', 'true')
    expect(model.value).toEqual([{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }])
    if (searchable) await expect.element(input).toHaveAttribute('placeholder', 'One, Two')
    else await expect.element(input).toHaveValue('One, Two')

    await one.click()
    await expect.element(one).toHaveAttribute('aria-selected', 'false')
    expect(model.value).toEqual([{ id: 'two', name: 'Two' }])
    await page.getByRole('button', { name: 'Clear selection' }).click()
    await expect.element(input).toHaveValue('')
    expect(model.value).toEqual([])
  })

  it.each([
    { searchable: true, variant: 'filled', message: 'Pick an item.', invalid: false },
    { searchable: false, variant: 'outlined', message: 'Pick an item.', invalid: false },
    { searchable: false, variant: 'filled', message: 'Item is required.', invalid: true },
    { searchable: true, variant: 'outlined', message: 'Item is required.', invalid: true },
  ] as const)('sets $variant field styling and anchors the menu above its $message message', async ({ searchable, variant, message, invalid }) => {
    const { host } = mountSelect(searchable, false, null, {
      variant, ...(invalid ? { error: message } : { helperMessage: message }), 'aria-describedby': 'extra-description',
    })
    const input = page.getByRole('combobox', { name: 'Item' })
    const container = host.querySelector<HTMLElement>('[data-slot="text-field-container"]')!
    const messageNode = page.getByText(message).element()
    const arrow = page.getByRole('button', { name: 'Show options' }).element().querySelector('svg')!
    const token = (name: string) => {
      const probe = document.createElement('span')
      probe.style.color = `var(--md-sys-color-${name})`
      host.append(probe)
      const color = getComputedStyle(probe).color
      probe.remove()
      return color
    }

    expect(getComputedStyle(container).borderRadius).toBe('16px')
    if (variant === 'filled') {
      expect(getComputedStyle(container).backgroundColor).toBe(token(invalid ? 'error-container' : 'surface-container'))
      expect(getComputedStyle(container).borderBottomWidth).toBe('0px')
      expect(container.querySelector('[data-slot$="-indicator"]')).toBeNull()
    }
    expect(getComputedStyle(arrow).color).toBe(token(invalid ? 'error' : 'on-surface-variant'))
    if (invalid) {
      await expect.element(page.getByRole('alert')).toHaveTextContent(message)
      await expect.element(input).toHaveAttribute('aria-invalid', 'true')
    }
    await expect.element(input).toHaveAttribute('aria-describedby', `extra-description ${messageNode.id}`)

    const bounds = container.getBoundingClientRect()
    await input.click()
    const list = page.getByRole('listbox')
    await vi.waitFor(() => {
      const menu = list.element().getBoundingClientRect()
      expect(Math.abs(menu.left - bounds.left)).toBeLessThan(2)
      expect(Math.abs(menu.width - bounds.width)).toBeLessThan(2)
      expect(Math.abs(menu.top - bounds.bottom - 4)).toBeLessThan(2)
    })
  })

  it.each([true, false])('keeps a disabled populated field out of the tab order (searchable %s)', async (searchable) => {
    mountSelect(searchable, false, 'two', { disabled: true, variant: 'filled' })
    const input = page.getByRole('combobox', { name: 'Item' })
    const trigger = page.getByRole('button', { name: 'Show options' })
    await expect.element(input).toBeDisabled()
    await expect.element(trigger).toBeDisabled()
    await expect.element(input).toHaveValue('Two')
    await expect.element(page.getByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()
    expect(getComputedStyle(trigger.element()).opacity).toBe('1')
    await userEvent.tab()
    await expect.element(page.getByRole('button', { name: 'Save' })).toHaveFocus()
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

    await expect.element(page.getByRole('combobox', { name: 'Category' })).toHaveAccessibleDescription('Category is required.')
    await expect.element(page.getByRole('combobox', { name: 'Priority' })).toHaveAccessibleDescription('Pick priority.')

    const switchField = host.querySelector<HTMLElement>('[data-slot="switch-field"]')!
    expect(switchField.querySelector('[data-slot="switch-label"]')?.textContent).toContain('Active')
    expect(switchField.querySelector('[data-slot="switch-label"]')?.textContent).toContain('Enable access.')

    const checkboxField = host.querySelector<HTMLElement>('[data-slot="checkbox-field"]')!
    expect(checkboxField.querySelector('[data-slot="checkbox-label"]')?.textContent).toContain('Accept terms')

    const textLabels = [...host.querySelectorAll<HTMLElement>('[data-slot="text-field-label"]')].map((el) => el.textContent)
    expect(textLabels).toEqual(['Category', 'Priority', 'Tags', 'Accent', 'Icon'])
  })
})
