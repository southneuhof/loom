import { afterEach, describe, expect, it, vi } from 'vitest'
import ImageInput from '../ImageInput.vue'
import { flush, mountCore } from '../../core/__tests__/harness'
import type { AssetValue } from '../../../assets/contracts'
import { asset, dropFile, mountInput, selectFiles, testAssetAdapter } from './harness'

const photo = asset('photo.png')
const png = (name = photo.name) => new File(['image'], name, { type: 'image/png' })
const remove = 'Remove image'
const choose = '[aria-label="Choose image source"]'

afterEach(() => vi.restoreAllMocks())

describe('ImageInput upload surface', () => {
  it('previews local files and revokes object URLs on removal and unmount', async () => {
    const first = png('first.png')
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValueOnce('blob:first').mockReturnValueOnce('blob:second')
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const view = mountInput(ImageInput, { model: null, props: { mode: 'file' }, framework: false })
    selectFiles(view.host, first)
    await view.flush()
    await vi.dynamicImportSettled()
    expect(view.find('img').getAttribute('src')).toBe('blob:first')
    expect(create).toHaveBeenCalledWith(first)

    view.click(remove)
    await view.flush()
    expect(revoke).toHaveBeenCalledWith('blob:first')
    selectFiles(view.host, png('second.png'))
    await view.flush()
    view.cleanup()
    expect(revoke).toHaveBeenCalledWith('blob:second')
  })

  it.each([false, true])('previews the uploaded asset and clears its model (multi=%s)', async multi => {
    const empty = multi ? [] : null
    const view = mountInput(ImageInput, {
      model: empty, props: { multi },
      adapters: { assets: { ...testAssetAdapter, upload: async () => photo } },
    })
    selectFiles(view.host, png())
    await view.flush()
    await vi.dynamicImportSettled()
    expect(view.model.value).toEqual(multi ? [photo] : photo)
    expect(view.find('img').getAttribute('src')).toBe(photo.url)
    expect(Boolean(view.find(choose))).toBe(multi)
    view.click(remove)
    await view.flush()
    expect(view.model.value).toEqual(empty)
    expect(view.find(choose)).not.toBeNull()
  })

  it('removes the image in its new position after parent reorder', async () => {
    const second = asset('second.png')
    const view = mountInput(ImageInput, { model: [photo, second], props: { multi: true } })
    await vi.dynamicImportSettled()
    view.model.value = [second, photo]
    await view.flush()
    expect([...view.host.querySelectorAll('img')].map(image => image.src)).toEqual([second.url, photo.url])
    view.click(remove)
    await view.flush()
    expect(view.model.value).toEqual([photo])
  })

  it('uses the preview resolver and prevents disabled removal without emitting changes', async () => {
    const update = vi.fn()
    const preview = (image: AssetValue) => ({ imageURL: '/full', thumbnailURL: `/thumb${image.id}` })
    const view = mountCore(ImageInput, {
      modelValue: photo, disabled: true, 'onUpdate:modelValue': update,
    }, { adapters: { assets: { ...testAssetAdapter, preview } } })
    await vi.dynamicImportSettled()
    expect(view.find('img')?.getAttribute('src')).toBe('/thumb/uploads/photo.png')
    view.find<HTMLButtonElement>('[aria-label="Remove image"]')!.click()
    await flush()
    expect(update).not.toHaveBeenCalled()
  })

  it('blocks disabled uploads and completes one accepted before disable', async () => {
    const result = Promise.withResolvers<AssetValue>()
    const upload = vi.fn(() => result.promise)
    const view = mountInput(ImageInput, {
      model: null, props: { disabled: true }, adapters: { assets: { ...testAssetAdapter, upload } },
    })
    selectFiles(view.host, png())
    await view.flush()
    expect(upload).not.toHaveBeenCalled()
    view.setProps({ disabled: false })
    await view.flush()
    selectFiles(view.host, png())
    await view.flush()
    view.setProps({ disabled: true })
    await view.flush()
    result.resolve(photo)
    await view.flush()
    expect(view.model.value).toEqual(photo)
  })

  it('keeps an external replacement when an older upload finishes', async () => {
    const replacement = asset('newer.png')
    const result = Promise.withResolvers<AssetValue>()
    const upload = vi.fn(() => result.promise)
    const view = mountInput(ImageInput, { model: photo, adapters: { assets: { ...testAssetAdapter, upload } } })
    await vi.dynamicImportSettled()
    dropFile(view.find('img'), png('old.png'))
    await view.flush()
    expect(upload).toHaveBeenCalledOnce()
    view.model.value = replacement
    await view.flush()
    result.resolve(asset('old.png'))
    await view.flush()
    expect(view.model.value).toEqual(replacement)
    expect(view.find('img').getAttribute('src')).toBe(replacement.url)
  })
})
