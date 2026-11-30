import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createApp, defineComponent, h, nextTick, ref, type App, type Component } from 'vue'
import '@vuepic/vue-datepicker/dist/main.css'
import DateInput from '../DateInput.vue'
import DateRangeInput from '../DateRangeInput.vue'
import MonthInput from '../MonthInput.vue'
import { FrameworkPlugin } from '../../../adapters/plugin'

const apps: App[] = []

async function frame(times = 4) {
  for (let attempt = 0; attempt < times; attempt += 1) {
    await Promise.resolve()
    await nextTick()
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    await nextTick()
  }
}

function mountPicker<T>(component: Component, props: Record<string, unknown>, initial: T) {
  const model = ref<unknown>(initial)
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(defineComponent({
    setup: () => () => h(component, {
      ...props,
      modelValue: model.value,
      'onUpdate:modelValue': (value: unknown) => { model.value = value },
    }),
  }))
  app.use(FrameworkPlugin)
  app.mount(host)
  apps.push(app)
  return { host, model }
}

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
  document.body.innerHTML = ''
})

function calendarDay(container: ParentNode, day: string) {
  const button = [...container.querySelectorAll<HTMLElement>('[data-slot="date-picker-cell"]:not([data-outside-view]):not([data-disabled])')]
    .find(cell => cell.textContent?.trim() === day)
  if (!button) throw new Error(`Calendar day ${day} is unavailable`)
  return button
}

describe('Loom date picker inputs', () => {
  it('shows an initial edit value and commits a picked day', async () => {
    const view = mountPicker(DateInput, {inline: true}, '2026-02-15')
    await frame()

    expect(calendarDay(view.host, '15').hasAttribute('data-selected')).toBe(true)
    await userEvent.click(calendarDay(view.host, '20'))
    await vi.waitFor(() => expect(view.model.value).toBe('2026-02-20'))
    expect(calendarDay(view.host, '20').hasAttribute('data-selected')).toBe(true)
  })

  it('keeps an empty model empty until a calendar day commits', async () => {
    const view = mountPicker(DateInput, {inline: true}, null)
    await frame()

    expect(view.model.value).toBeNull()
    await userEvent.click(calendarDay(view.host, '20'))
    await vi.waitFor(() => expect(view.model.value).toMatch(/^\d{4}-\d{2}-\d{2}$/))
  })

  it('keeps editable date text, the form label, and the docked calendar', async () => {
    const validation = vi.fn()
    const view = mountPicker(DateInput, {
      id: 'date-control',
      label: 'Date',
      placeholder: 'Enter a date',
      helperMessage: 'Use year-month-day format.',
      'onValidation:error': validation,
    }, null)
    await frame()

    const input = view.host.querySelector<HTMLInputElement>('#date-control')!
    expect(input.readOnly).toBe(false)
    expect(input.placeholder).toBe('Enter a date')
    expect(view.host.querySelector('label[for="date-control"]')?.textContent).toContain('Date')
    const helper = view.host.querySelector<HTMLElement>('[id$="-helper"]')!
    expect(input.getAttribute('aria-describedby')).toContain(helper.id)
    const calendar = view.host.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!
    await userEvent.click(calendar)
    await vi.waitFor(() => expect(document.querySelector('[data-slot="date-picker-calendar"]')).not.toBeNull())
    await userEvent.keyboard('{Escape}')

    await userEvent.fill(input, '2026-02-31')
    expect(view.model.value).toBeNull()
    expect(validation).toHaveBeenLastCalledWith('Enter a valid date.')
    await userEvent.fill(input, '2026-03-20')
    await vi.waitFor(() => expect(view.model.value).toBe('2026-03-20'))
    expect(validation).toHaveBeenLastCalledWith(undefined)
  })

  it('commits both local range endpoints together', async () => {
    const view = mountPicker(DateRangeInput, {inline: true, locale: 'en-US'}, ['2026-11-10', '2026-11-12'])
    await frame()

    await userEvent.click(calendarDay(view.host, '15'))
    expect(view.model.value).toEqual(['2026-11-10', '2026-11-12'])
    await userEvent.click(calendarDay(view.host, '20'))
    await vi.waitFor(() => expect(view.model.value).toEqual(['2026-11-15', '2026-11-20']))
  })

  it('keeps a locale-aligned week as two date-only endpoints', async () => {
    const view = mountPicker(DateRangeInput, {inline: true, unit: 'week', locale: 'en-GB'}, ['2026-11-09', '2026-11-15'])
    await frame()

    await userEvent.click(calendarDay(view.host, '18'))
    await vi.waitFor(() => expect(view.model.value).toEqual(['2026-11-16', '2026-11-22']))
  })

  it('keeps the month placeholder and stock read-only input affordances', async () => {
    const view = mountPicker(MonthInput, {
      id: 'month-control',
      label: 'Month',
      placeholder: 'Choose a month',
    }, null)
    await frame(6)

    const input = view.host.querySelector<HTMLInputElement>('#month-control')!
    expect(input.placeholder).toBe('Choose a month')
    expect(input.inputMode).toBe('none')
    expect(input.readOnly).toBe(true)
    expect(input.classList.contains('dp__input_readonly')).toBe(true)
    expect(input.classList.contains('dp__input_reg')).toBe(true)
    expect(view.host.querySelector('.dp__input_icon')).not.toBeNull()

    view.host.querySelector<HTMLElement>('.dp__input_icon')!.click()
    await frame()
    expect(document.querySelector('.dp__menu')).not.toBeNull()
  })
})
