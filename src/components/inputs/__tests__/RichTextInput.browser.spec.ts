import { describe, expect, it, vi } from 'vitest'
import { frame, mountInput } from './harness'
import tinymce from 'tinymce/tinymce'
import { createFrameworkQueryClient } from '../../../query/client'
import RichTextInput from '../RichTextInput.vue'

describe('RichTextInput live control links', () => {
  it('updates iframe descriptions without replacing editor content or focus', async () => {
    const { host, setProps, cleanup } = mountInput(RichTextInput, {
      model: 'Persistent editor text.',
      props: {
        id: 'rich-text-control', label: 'Description',
        helperMessage: 'Initial helper.', error: 'Initial error.',
        'aria-describedby': 'authored-description',
      },
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })

    await vi.waitFor(() => {
      expect(host.querySelector('iframe')).not.toBeNull()
      expect(tinymce.get('rich-text-control')).toBeDefined()
    }, { timeout: 15000 })

    const editor = tinymce.get('rich-text-control')!
    const originalFrame = host.querySelector('iframe')!
    const initialDescriptions = originalFrame.getAttribute('aria-describedby')?.split(/\s+/) ?? []
    const initialHelper = host.querySelector<HTMLElement>('[id$="-helper"]')!
    const initialError = host.querySelector<HTMLElement>('[role="alert"]')!
    expect(initialDescriptions).toContain('authored-description')
    expect(initialDescriptions).toContain(initialHelper.id)
    expect(initialDescriptions).toContain(initialError.id)
    expect(originalFrame.getAttribute('aria-invalid')).toBe('true')

    originalFrame.focus()
    expect(document.activeElement).toBe(originalFrame)

    setProps({ error: '', helperMessage: 'Updated helper.' })
    await vi.waitFor(async () => {
      await frame(1)
      expect(originalFrame.getAttribute('aria-invalid')).toBeNull()
      expect(originalFrame.getAttribute('aria-describedby')).not.toContain(initialError.id)
    })

    const updatedDescriptions = originalFrame.getAttribute('aria-describedby')?.split(/\s+/) ?? []
    expect(updatedDescriptions).toContain('authored-description')
    expect(updatedDescriptions).toContain(initialHelper.id)
    expect(updatedDescriptions).not.toContain(initialError.id)
    expect(host.querySelector('[role="alert"]')).toBeNull()
    expect(host.querySelector('iframe')).toBe(originalFrame)
    expect(tinymce.get('rich-text-control')).toBe(editor)
    expect(editor.getContent()).toContain('Persistent editor text.')
    expect(document.activeElement).toBe(originalFrame)

    cleanup()
    await vi.waitFor(() => expect(tinymce.get('rich-text-control')).toBeNull())
  })
})
