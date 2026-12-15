import { defineComponent } from 'vue'
import { describe, expect, it } from 'vitest'
import { mountCore } from '../../components/core/__tests__/harness'
import ImagePreview from '../../components/base/ImagePreview.vue'
import { useAssetAdapter } from '../provider'
import type { AssetAdapter, AssetValue } from '../contracts'

const value: AssetValue = {
  kind: 'file',
  id: 'uploads/photo.png',
  url: '/photo.png',
  name: 'photo.png',
}

function assetAdapter(prefix: string): AssetAdapter {
  return {
    read(input) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) return null
      return input as AssetValue
    },
    preview(asset) {
      return { imageURL: `${prefix}${asset.url}`, thumbnailURL: `${prefix}${asset.url}` }
    },
    upload: async () => value,
  }
}

function mountImage(adapter: AssetAdapter | undefined, props: Record<string, unknown>) {
  return mountCore(ImagePreview, props, { adapters: { assets: adapter } })
}

function mountAdapter(adapter: AssetAdapter) {
  let service!: AssetAdapter
  mountCore(defineComponent({
    setup() {
      service = useAssetAdapter()
      return () => null
    },
  }), {}, { adapters: { assets: adapter } })
  return service
}

describe('application asset adapter', () => {
  it('keeps canonical reads unchanged and preserves null', () => {
    const { read } = mountAdapter(assetAdapter(''))
    expect(read(value)).toBe(value)
    expect(read(null)).toBeNull()
  })

  it('isolates image previews between applications', () => {
    const first = mountImage(assetAdapter('/first'), { asset: value })
    const second = mountImage(assetAdapter('/second'), { asset: value })

    expect(first.host.querySelector('img')?.getAttribute('src')).toBe('/first/photo.png')
    expect(second.host.querySelector('img')?.getAttribute('src')).toBe('/second/photo.png')
  })

  it('requires the service for asset previews while keeping URL previews independent', () => {
    for (const asset of [value, null]) {
      expect(() => mountImage(undefined, { asset })).toThrow('ASSET_ADAPTER_REQUIRED')
    }
    expect(mountImage(undefined, { imageURL: '/url-only.png' }).find('img')?.getAttribute('src')).toBe('/url-only.png')
  })

  it('rejects malformed service results and mixed preview sources', () => {
    const malformed = { ...assetAdapter(''), read: () => ({ ...value, id: 1 }) as unknown as AssetValue }
    expect(() => mountImage(malformed, { asset: value })).toThrow('ASSET_ADAPTER_INVALID_RESULT')
    expect(() => mountImage(assetAdapter(''), { asset: value, imageURL: '/photo.png' })).toThrow('ASSET_PREVIEW_SOURCE_CONFLICT')
  })

  it('rejects malformed preview and upload results with the service diagnostic', async () => {
    const service = mountAdapter({
      ...assetAdapter(''),
      preview: () => null as unknown as ReturnType<AssetAdapter['preview']>,
      upload: async () => 'uploads/photo.png' as unknown as AssetValue,
    })
    expect(() => service.preview(value)).toThrow('ASSET_ADAPTER_INVALID_RESULT')
    await expect(service.upload(new File(['photo'], 'photo.png'), {})).rejects.toThrow('ASSET_ADAPTER_INVALID_RESULT')
  })
})
