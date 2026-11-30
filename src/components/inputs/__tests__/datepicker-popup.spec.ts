import { createApp, defineComponent, h, nextTick, type Component } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MonthInput from '../MonthInput.vue'
import YearInput from '../YearInput.vue'

const picker = vi.hoisted(() => ({
  latest: {} as Record<string, unknown>,
  triggerBlur: undefined as (() => void) | undefined,
  triggerModelUpdate: undefined as (() => void) | undefined,
}))

vi.mock('@vuepic/vue-datepicker', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      inheritAttrs: false,
      props: {
        modelValue: null,
        teleport: null,
        config: null,
        autoApply: Boolean,
        inline: Boolean,
        timePicker: Boolean,
        range: Boolean,
        weekPicker: Boolean,
        monthPicker: Boolean,
        yearPicker: Boolean,
        format: Function,
      },
      setup(props, { attrs, emit }) {
        return () => {
          picker.latest = { ...props, class: attrs.class }
          picker.triggerBlur = () => emit('blur')
          picker.triggerModelUpdate = () => emit('update:model-value')
          return h('div', {
            'data-testid': 'mock-datepicker',
            class: attrs.class,
            onFocusout: attrs.onFocusout,
          })
        }
      },
      emits: ['blur', 'update:model-value'],
    }),
  }
})

const inputs: Array<[string, Component]> = [
  ['Month', MonthInput],
  ['Year', YearInput],
]

async function mountInput(component: Component, props: Record<string, unknown> = {}, listeners: Record<string, unknown> = {}) {
  const host = document.createElement('div')
  const app = createApp(defineComponent({
    setup: () => () => h(component, { ...props, ...listeners }),
  }))
  app.mount(host)
  await nextTick()
  return {
    host,
    unmount: () => {
      app.unmount()
      host.remove()
    },
  }
}

describe('datepicker popup safety', () => {
  beforeEach(() => {
    picker.latest = {}
    picker.triggerBlur = undefined
    picker.triggerModelUpdate = undefined
  })

  it.each(inputs)('%s uses shared popup defaults', async (_name, component) => {
    const view = await mountInput(component)

    expect(picker.latest.teleport).toBe(true)
    expect(picker.latest.config).toEqual({
      allowPreventDefault: false,
      allowStopPropagation: true,
    })
    expect(picker.latest.class).toContain('pointer-events-auto')
    view.unmount()
  })

  it.each(inputs)('%s preserves an explicit teleport target', async (_name, component) => {
    const view = await mountInput(component, { teleport: '#picker-root' })

    expect(picker.latest.teleport).toBe('#picker-root')
    view.unmount()
  })

  it.each(inputs)('%s validates on picker blur, not internal focusout', async (_name, component) => {
    const touch = vi.fn()
    const view = await mountInput(component, {}, { 'onValidation:touch': touch })
    const pickerRoot = view.host.querySelector<HTMLElement>('[data-testid="mock-datepicker"]')!
    const outside = document.createElement('button')
    document.body.append(outside)

    pickerRoot.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: outside }))
    expect(touch).not.toHaveBeenCalled()

    picker.triggerBlur?.()
    expect(touch).toHaveBeenCalledOnce()

    outside.remove()
    view.unmount()
  })

  it.each(inputs)('%s treats a model update as input, not validation', async (_name, component) => {
    const touch = vi.fn()
    const view = await mountInput(component, {}, { 'onValidation:touch': touch })

    picker.triggerModelUpdate?.()
    picker.triggerBlur?.()
    await nextTick()
    expect(touch).not.toHaveBeenCalled()

    picker.triggerBlur?.()
    expect(touch).toHaveBeenCalledOnce()

    view.unmount()
  })

  it.each([
    ['Month', MonthInput, 'monthPicker'],
    ['Year', YearInput, 'yearPicker'],
  ] as const)('%s keeps its dedicated picker mode', async (_name, component, mode) => {
    const view = await mountInput(component)
    expect(picker.latest[mode]).toBe(true)
    view.unmount()
  })
})
