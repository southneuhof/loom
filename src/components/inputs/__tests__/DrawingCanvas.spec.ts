import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref, type Component } from 'vue'
import DrawingCanvas from '../DrawingCanvas.vue'
import { mountInput } from './harness'

function drawingContext() {
  const context = {
    clearRect: vi.fn(), drawImage: vi.fn(), stroke: vi.fn(),
    getImageData: () => ({ data: new Uint8ClampedArray([0, 0, 0, 255]) }),
    beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob(['drawing bytes'], { type: 'image/png' })))
  return context
}

function mountCanvas(model: File | null, transform?: (file: File, context: { signal: AbortSignal }) => Promise<File>) {
  const context = drawingContext()
  const view = mountInput(DrawingCanvas, { model, props: { mode: 'file', transform }, framework: false })
  const canvas = view.find<HTMLCanvasElement>('canvas')
  Object.defineProperty(canvas, 'setPointerCapture', { value: vi.fn() })
  return { view, canvas, context }
}

function pointerEvent(type: string, x: number, y: number): PointerEvent {
  const event = new Event(type, { bubbles: true }) as PointerEvent
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    offsetX: { value: x },
    offsetY: { value: y },
  })
  return event
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('DrawingCanvas file mode', () => {
  it('keeps canvas controls from submitting their parent form', async () => {
    const model = ref<File | null>(null)
    const submit = vi.fn()
    drawingContext()
    const host = document.createElement('div')
    const app = createApp(defineComponent({
      setup: () => () => h('form', {
        onSubmit: (event: Event) => {
          event.preventDefault()
          submit()
        },
      }, [h(DrawingCanvas as Component, {
        mode: 'file',
        modelValue: model.value,
        'onUpdate:modelValue': (value: File | null) => { model.value = value },
      })]),
    }))
    app.mount(host)
    await nextTick()
    await nextTick()

    for (const label of ['Draw mode', 'Erase mode', 'Clear drawing', 'Save drawing']) {
      host.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click()
    }
    await nextTick()

    expect(submit).not.toHaveBeenCalled()
    app.unmount()
    host.remove()
  })

  it('cancels stale image restores and revokes their object URL', async () => {
    const source = new File(['source'], 'signature.png', { type: 'image/png' })
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL')
    class PendingImage {
      crossOrigin: string | null = null
      onload: ((event: Event) => unknown) | null = null
      onerror: ((event: Event) => unknown) | null = null
      sources: string[] = []

      set src(value: string) {
        this.sources.push(value)
      }
    }
    const images: PendingImage[] = []
    const ImageConstructor = class extends PendingImage {
      constructor() {
        super()
        images.push(this)
      }
    }
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:stale')
    vi.stubGlobal('Image', ImageConstructor)
    const { view, context } = mountCanvas(source)
    await view.flush()

    expect(images).toHaveLength(1)
    expect(images[0]?.sources).toEqual(['blob:stale'])
    view.model.value = null
    await view.flush()

    expect(images[0]?.sources).toEqual(['blob:stale', ''])
    expect(images[0]?.onload).toBeNull()
    expect(images[0]?.onerror).toBeNull()
    expect(revokeUrl).toHaveBeenCalledWith('blob:stale')
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('cancels a pending local drawing operation and ignores its late result', async () => {
    const output = Promise.withResolvers<File>()
    let signal: AbortSignal | undefined
    const transform = vi.fn((_file: File, context: { signal: AbortSignal }) => {
      signal = context.signal
      return output.promise
    })
    const { view, canvas } = mountCanvas(null, transform)
    await view.flush()

    canvas.dispatchEvent(pointerEvent('pointerdown', 10, 20))
    canvas.dispatchEvent(pointerEvent('pointerup', 10, 20))
    view.click('Save drawing')
    await view.flush()
    expect(view.host.querySelector('[role="status"]')?.textContent).toContain('Processing drawing')
    expect(signal?.aborted).toBe(false)

    view.click('Cancel pending drawing')
    await view.flush()
    expect(signal?.aborted).toBe(true)
    output.resolve(new File(['late'], 'drawing.png', { type: 'image/png' }))
    await view.flush()

    expect(view.model.value).toBeNull()
    expect(view.host.querySelector('[role="status"]')).toBeNull()
  })

  it('restores local images, exports a drawing File, and clears the model', async () => {
    const source = new File(['source'], 'signature.png', { type: 'image/png' })
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValueOnce('blob:source').mockReturnValueOnce('blob:drawing')
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL')
    class LoadedImage {
      crossOrigin: string | null = null
      onload: ((event: Event) => unknown) | null = null
      onerror: ((event: Event) => unknown) | null = null

      set src(_value: string) {
        queueMicrotask(() => this.onload?.(new Event('load')))
      }
    }
    vi.stubGlobal('Image', LoadedImage)
    const { view, canvas, context } = mountCanvas(source)
    await view.flush()

    expect(createUrl).toHaveBeenCalledWith(source)
    expect(revokeUrl).toHaveBeenCalledWith('blob:source')
    expect(context.drawImage).toHaveBeenCalled()

    canvas.dispatchEvent(pointerEvent('pointerdown', 10, 20))
    canvas.dispatchEvent(pointerEvent('pointermove', 30, 40))
    canvas.dispatchEvent(pointerEvent('pointerup', 30, 40))
    expect(context.stroke).toHaveBeenCalled()

    view.click('Save drawing')
    await view.flush()
    expect(view.model.value).toBeInstanceOf(File)
    expect((view.model.value as File).name).toBe('drawing.png')
    expect((view.model.value as File).type).toBe('image/png')
    expect((view.model.value as File).size).toBe(13)
    expect(revokeUrl).toHaveBeenCalledWith('blob:drawing')

    view.click('Clear drawing')
    await view.flush()
    expect(view.model.value).toBeNull()
    expect(context.clearRect).toHaveBeenCalled()
  })
})
