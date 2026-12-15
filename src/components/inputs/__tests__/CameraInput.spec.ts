import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AssetValue } from '../../../assets/contracts'
import CameraInput from '../CameraInput.vue'
import { asset, mountInput, testAssetAdapter } from './harness'

const stored = asset('current.png')
const replacement = asset('replacement.png')
const mediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices')

function createStream() {
  const stop = vi.fn()
  const stream = {
    getTracks: () => [{ stop }],
    getVideoTracks: () => [{ getSettings: () => ({ width: 640, height: 480 }) }],
  } as unknown as MediaStream
  return { stream, stop }
}

async function openCamera(getStream: () => Promise<MediaStream>, local = false) {
  const getUserMedia = vi.fn(getStream)
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => callback(new Blob(['png'], { type })))
  const request = Promise.withResolvers<AssetValue>()
  const upload = vi.fn((_file: Blob) => request.promise)
  const view = mountInput(CameraInput, local
    ? { model: null, props: { mode: 'file' }, framework: false }
    : { model: stored, adapters: { assets: { ...testAssetAdapter, upload } } })
  const button = (name: string) => [...view.host.querySelectorAll('button')].find(b => b.textContent?.includes(name))!
  async function click(name: string) {
    document.querySelector<HTMLButtonElement>(`[role="dialog"] button[aria-label="${name}"]`)!.click()
    await view.flush()
  }
  button(local ? 'Open camera' : 'Retake photo').click()
  await view.flush()
  expect(getUserMedia).toHaveBeenCalledOnce()
  const video = document.querySelector<HTMLVideoElement>('[role="dialog"] video')!
  return { view, video, button, click, getUserMedia, request, upload }
}

afterEach(() => {
  vi.restoreAllMocks()
  if (mediaDevices) Object.defineProperty(navigator, 'mediaDevices', mediaDevices)
  else Reflect.deleteProperty(navigator, 'mediaDevices')
  document.body.innerHTML = ''
})

describe('CameraInput async ownership', () => {
  it('commits a local capture without an asset adapter and stops the stream', async () => {
    const current = createStream()
    const { view, click } = await openCamera(async () => current.stream, true)
    await click('Take photo')
    await click('Save photo')
    expect(view.model.value).toBeInstanceOf(File)
    expect(view.model.value).toMatchObject({ name: 'capture.png', type: 'image/png' })
    expect(current.stop).toHaveBeenCalledOnce()
  })

  it.each([false, true])('stops the previous stream on retake, including late arrivals (late=%s)', async late => {
    const old = createStream()
    const next = createStream()
    const first = Promise.withResolvers<MediaStream>()
    const second = Promise.withResolvers<MediaStream>()
    if (!late) first.resolve(old.stream)
    const requests = [first, second]
    const { view, video, click, getUserMedia } = await openCamera(() => requests.shift()!.promise)
    if (!late) expect(video.srcObject).toBe(old.stream)
    await click('Take photo')
    await click('Retake photo')
    expect(getUserMedia).toHaveBeenCalledTimes(2)
    if (late) first.resolve(old.stream)
    await view.flush()
    expect(old.stop).toHaveBeenCalledOnce()
    expect(video.srcObject).toBeFalsy()
    second.resolve(next.stream)
    await view.flush()
    expect(video.srcObject).toBe(next.stream)
  })

  it('closes the camera and stops a late stream on mode change', async () => {
    const stale = createStream()
    const request = Promise.withResolvers<MediaStream>()
    const { view } = await openCamera(() => request.promise, true)
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    view.setProps({ mode: 'asset' })
    await view.flush()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    request.resolve(stale.stream)
    await view.flush()
    expect(stale.stop).toHaveBeenCalledOnce()
  })

  it.each(['close', 'unmount'])('stops and detaches the active stream on %s', async change => {
    const current = createStream()
    const { view, video, click } = await openCamera(async () => current.stream)
    expect(video.srcObject).toBe(current.stream)
    if (change === 'close') await click('Close')
    else view.cleanup()
    expect(current.stop).toHaveBeenCalledOnce()
    expect(video.srcObject).toBeNull()
  })

  it.each(['disable', 're-enable', 'reset', 'replacement'])('ignores a camera failure after %s', async change => {
    const stream = Promise.withResolvers<MediaStream>()
    const { view, button } = await openCamera(() => stream.promise)
    if (change === 'reset') button('Remove photo').click()
    else if (change === 'replacement') view.model.value = replacement
    else {
      view.setProps({ disabled: true })
      await view.flush()
      if (change === 're-enable') view.setProps({ disabled: false })
    }
    await view.flush()
    stream.reject(new Error('Camera permission was denied.'))
    await view.flush()
    expect(view.find('[role=alert]')).toBeNull()
  })

  it.each(['reset', 'replacement', 'disable'])('only reports a still-current upload failure after %s', async change => {
    const { view, click, upload, request, button } = await openCamera(async () => createStream().stream)
    await click('Take photo')
    await click('Save photo')
    await vi.waitFor(() => expect(upload).toHaveBeenCalledOnce())
    expect(upload.mock.calls[0][0]).toBeInstanceOf(File)
    expect(upload.mock.calls[0][0]).toMatchObject({ name: 'capture.png', type: 'image/png' })
    if (change === 'reset') button('Remove photo').click()
    else if (change === 'replacement') view.model.value = replacement
    else view.setProps({ disabled: true })
    await view.flush()
    request.reject(new Error('Upload was rejected.'))
    await view.flush()
    expect(view.model.value).toEqual(change === 'reset' ? null : change === 'replacement' ? replacement : stored)
    if (change === 'disable') expect(view.find('[role=alert]').textContent).toBe('Upload was rejected.')
    else expect(view.find('[role=alert]')).toBeNull()
  })
})
