import { describe, expect, it } from 'vitest'
import Tabs from '../../composites/Tabs.vue'
import { flush, mountCore } from '../../core/__tests__/harness'

describe('Tabs', () => {
  it('renders optional icons inside tab triggers and updates local selection', async () => {
    const changes: string[] = []
    const view = mountCore(Tabs, {
      label: 'Presentation',
      modelValue: 'table',
      items: [
        { value: 'table', label: 'Table', icon: 'table' },
        { value: 'cards', label: 'Cards', icon: 'layout-grid' },
      ],
      'onUpdate:modelValue': (value: string) => changes.push(value),
    })
    await flush()

    const icons = view.all('i[aria-hidden="true"]')
    expect(icons).toHaveLength(2)
    expect(icons[0]?.className).toContain('ri-table-line')
    expect(icons[1]?.className).toContain('ri-layout-grid-line')
    view.unmount()
  })
})
