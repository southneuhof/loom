import { onTestFinished, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import type { Coordinate, LocationOperations, LocationPrediction } from '../../../contracts'
import LocationInput from '../form-inputs/LocationInput.vue'
import { mountInput } from '../../inputs/__tests__/harness'
import { flush, mountCore } from '../../core/__tests__/harness'
import { createFrameworkQueryClient } from '../../../query/client'

vi.mock('vue3-google-map', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    GoogleMap: defineComponent({
      props: { apiKey: String },
      emits: ['click'],
      setup(props, { emit, slots }) {
        return () => h('div', {
          class: 'location-map',
          ...{ 'data-api-key': props.apiKey },
          onClick: () => emit('click', { latLng: { lat: () => -5, lng: () => 110 } }),
        }, slots.default?.())
      },
    }),
    Marker: defineComponent({ render: () => h('div') }),
  }
})

vi.mock('../../inputs/SearchBox.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      props: { modelValue: String, placeholder: String },
      emits: ['update:modelValue'],
      setup(props, { attrs, emit }) {
        return () => h('input', {
          ...attrs,
          value: props.modelValue ?? '',
          placeholder: props.placeholder,
          onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLInputElement).value),
        })
      },
    }),
  }
})

vi.mock('../../base/Icon.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ render: () => h('span') }) }
})

const harbor = { lat: -6, lng: 111 }
const operations: LocationOperations = {
  mapConfig: async () => ({ apiKey: 'map-key' }),
  autocomplete: async () => [{ id: 'harbor', primaryText: 'Harbor' }],
  detail: async () => harbor,
}

async function mountLocation(overrides: Partial<LocationOperations> = {}) {
  const view = mountInput<Coordinate | null | undefined>(LocationInput, {
    model: undefined,
    props: { operations: { ...operations, ...overrides } },
    queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
  })
  await flush()
  const input = view.find<HTMLInputElement>('input[role="combobox"]')
  return {
    ...view, input,
    async search(value: string) {
      input.value = value
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await flush()
    },
    async selectHarbor() {
      await this.search('harbor')
      const suggestion = document.querySelector<HTMLElement>('[role="option"]')!
      expect(suggestion.textContent?.trim()).toBe('Harbor')
      suggestion.click()
      await flush()
    },
  }
}

function mockPosition() {
  const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation')
  let complete!: PositionCallback
  const getCurrentPosition = (success: PositionCallback) => { complete = success }
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } })
  onTestFinished(() => {
    if (original) Object.defineProperty(navigator, 'geolocation', original)
    else Reflect.deleteProperty(navigator, 'geolocation')
  })
  const latitude = vi.fn(() => -5)
  const longitude = vi.fn(() => 110)
  return {
    latitude, longitude,
    resolve: () => complete({
      coords: {
        get latitude() { return latitude() },
        get longitude() { return longitude() },
        accuracy: 1, altitude: null, altitudeAccuracy: null, heading: null, speed: null,
      },
      timestamp: 1,
    }),
  }
}

describe('LocationInput model form', () => {
  it('shows an empty state only after search completes and closes on Escape', async () => {
    const pending = Promise.withResolvers<readonly LocationPrediction[]>()
    const view = await mountLocation({ autocomplete: () => pending.promise })
    await view.search('missing')
    expect(document.querySelector('[role="progressbar"]')?.getAttribute('aria-label')).toBe('Searching…')
    expect(document.body.textContent).not.toContain('No results')
    pending.resolve([])
    await flush()
    expect(document.body.textContent).toContain('No results')
    view.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flush()
    expect(document.body.textContent).not.toContain('No results')
  })

  it('selects a search result with ArrowDown and Enter', async () => {
    const view = await mountLocation()
    await view.search('harbor')
    for (const key of ['ArrowDown', 'Enter']) view.input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    await flush()
    expect(view.model.value).toEqual(harbor)
    expect(document.querySelector('[role="option"]')).toBeNull()
    expect(view.input.placeholder).toBe('Harbor')
  })

  it('uses a unique generated input id and keeps explicit ids', async () => {
    const { host } = mountCore({
      render: () => h('div', [
        h(LocationInput, { operations }),
        h(LocationInput, { operations }),
        h(LocationInput, { operations, id: 'explicit-location' }),
      ]),
    }, {})
    await flush()
    const inputs = host.querySelectorAll('input')
    expect(inputs).toHaveLength(3)
    expect(inputs[0]!.id).not.toBe('')
    expect(inputs[1]!.id).not.toBe('')
    expect(inputs[0]!.id).not.toBe(inputs[1]!.id)
    expect(inputs[2]!.id).toBe('explicit-location')
  })

  it('shows a map configuration failure', async () => {
    const view = await mountLocation({ mapConfig: async () => { throw new Error('Map configuration failed.') } })
    expect(view.host.textContent).toContain('Unable to load map.')
  })

  it('selects coordinates without exposing provider metadata and clears the position', async () => {
    const mapConfig = vi.fn(operations.mapConfig)
    const autocomplete = vi.fn(operations.autocomplete)
    const detail = vi.fn(async () => ({ ...harbor, name: 'Harbor', formatted_address: 'Harbor road' }))
    const view = await mountLocation({ mapConfig, autocomplete, detail })
    await vi.dynamicImportSettled()
    expect(mapConfig).toHaveBeenCalledWith({ signal: expect.any(AbortSignal) })
    const map = view.find('.location-map')
    expect(map.getAttribute('data-api-key')).toBe('map-key')
    map.click()
    await flush()
    expect(view.model.value).toEqual({ lat: -5, lng: 110 })
    expect(view.host.querySelectorAll('input')).toHaveLength(1)

    await view.selectHarbor()
    expect(autocomplete).toHaveBeenCalledWith({ input: 'harbor', signal: expect.any(AbortSignal) })
    expect(detail).toHaveBeenCalledWith({ id: 'harbor', signal: expect.any(AbortSignal) })
    expect(view.model.value).toEqual(harbor)
    expect(view.host.querySelectorAll('input')).toHaveLength(1)
    view.click('Clear location')
    await flush()
    expect(view.model.value).toBeNull()
  })

  it.each(['success', 'failure'])('ignores a stale autocomplete %s after a new search', async (outcome) => {
    const first = Promise.withResolvers<readonly LocationPrediction[]>()
    let firstSignal: AbortSignal | undefined
    const view = await mountLocation({
      autocomplete({ input, signal }) {
        if (input !== 'first') return [{ id: 'latest', primaryText: 'Latest' }]
        firstSignal = signal
        return first.promise
      },
    })
    await view.search('first')
    await view.search('latest')
    if (outcome === 'success') first.resolve([{ id: 'first', primaryText: 'First' }])
    else first.reject(new Error('Stale location failure.'))
    await flush()

    expect(firstSignal?.aborted).toBe(true)
    expect(document.body.textContent).toContain('Latest')
    expect(document.body.textContent).not.toContain('First')
    expect(document.body.textContent).not.toContain('Stale location failure.')
  })

  it('ignores a geolocation result after the user selects a prediction', async () => {
    const position = mockPosition()
    const pending = Promise.withResolvers<Coordinate>()
    const detail = vi.fn(() => pending.promise)
    const view = await mountLocation({ detail })
    view.click('Use current location')
    await view.selectHarbor()
    expect(detail).toHaveBeenCalledWith({ id: 'harbor', signal: expect.any(AbortSignal) })
    position.resolve()
    await flush()
    expect(view.model.value).toBeUndefined()
    pending.resolve(harbor)
    await flush()
    expect(view.model.value).toEqual(harbor)
  })

  it('ignores a geolocation result after unmount', async () => {
    const position = mockPosition()
    const view = await mountLocation()
    view.click('Use current location')
    view.cleanup()
    position.resolve()
    await flush()
    expect(position.latitude).not.toHaveBeenCalled()
    expect(position.longitude).not.toHaveBeenCalled()
    expect(view.model.value).toBeUndefined()
  })
})
