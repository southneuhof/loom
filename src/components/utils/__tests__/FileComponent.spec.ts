import { describe, expect, it } from 'vitest'
import { mountCore } from '../../core/__tests__/harness'
import FileComponent from '../FileComponent.vue'

const asset = {
  kind: 'file' as const,
  id: 'documents/contract.pdf',
  url: 'https://files.test/contract.pdf',
  name: 'contract.pdf',
  mimeType: 'application/pdf',
}
describe('FileComponent source modes', () => {
  it.each([
    { filename: 'manual.pdf' },
    { ext: 'pdf' },
    { url: 'https://files.test/manual.pdf' },
  ])('rejects a second preview source %j in asset mode', (source) => {
    expect(() => mountCore(FileComponent, { asset, ...source })).toThrow('ASSET_PREVIEW_SOURCE_CONFLICT')
  })

  it('uses the canonical asset filename for its preview', () => {
    const mounted = mountCore(FileComponent, { asset })

    expect(mounted.host.textContent).toContain(asset.name)
    expect(mounted.host.textContent).toContain('Preview')
  })

  it('keeps URL-only file presentation with an explicit extension', () => {
    const mounted = mountCore(FileComponent, { filename: 'manual', url: '/manual', ext: 'pdf' })

    expect(mounted.host.textContent).toContain('Preview')
  })
})
