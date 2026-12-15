import { describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import ListView from '../ListView.vue'
import { flush, mountCore } from '../../core/__tests__/harness'

describe('ListView standard action overrides', () => {
  function mountWith(slots: Record<string, unknown>, overrides: Record<string, unknown> = {}) {
    return mountCore(ListView, {
      table: { columns: { name: {} }, data: [{ id: '1', name: 'Admin' }] },
      createRoute: { name: 'test-route' },
      detailRoute: (record: { id: string }) => `/records/${record.id}`,
      updateRoute: (record: { id: string }) => `/records/${record.id}/edit`,
      can: (operation: string, record?: { id: string }) => operation !== 'delete' || record?.id === '1',
      deleteRecord: async () => undefined,
      recordIdentity: (record: { id: string }) => record.id,
      ...overrides,
    }, { slots })
  }

  it('keeps action order, labels and targets as permissions and handlers change', async () => {
    const view = mountWith({ 'resource-action': () => h('button', { class: 'import' }, 'Import') })
    await flush()
    const create = () => view.find('a[href="/"]')
    const remove = () => view.find('button[aria-label="Delete"]')
    expect(view.find('a[aria-label="View"]')).not.toBeNull()
    expect(view.find('a[aria-label="Edit"]')).not.toBeNull()
    expect(remove()).not.toBeNull()
    expect(create()?.textContent).toContain('Create')
    expect(view.find('.import')!.compareDocumentPosition(create()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    await view.setProps({
      actionLabels: { create: 'New Sale', view: 'Open Sale', edit: 'Change Sale', delete: 'Remove Sale' },
    })
    expect(create()?.textContent).toContain('New Sale')
    expect(view.find('a[aria-label="Open Sale"]')?.getAttribute('href')).toBe('/records/1')
    expect(view.find('a[aria-label="Change Sale"]')?.getAttribute('href')).toBe('/records/1/edit')
    expect(view.find('button[aria-label="Remove Sale"]')).not.toBeNull()

    await view.setProps({ actionLabels: undefined, deleteRecord: undefined, recordIdentity: undefined })
    expect(remove()).toBeNull()
    await view.setProps({ can: () => false })
    expect(create()).toBeNull()
    expect(view.text()).not.toContain('Create')
  })

  it('applies row permission checks to replacements and hides the native actions', async () => {
    const view = mountWith({
      'row-actions-view': ({ record, can }) => h('span', can('delete', record) ? 'Editable' : 'Read only'),
      'row-actions-edit': () => h('span', 'Change'),
      'row-actions-delete': () => h('span', 'Remove'),
    })
    await flush()
    const labels = () => view.all('tbody td:last-child span').map(node => node.textContent)
    expect(labels()).toEqual(['Editable', 'Change', 'Remove'])
    expect(view.find('tbody a, tbody button')).toBeNull()

    await view.setProps({ can: (operation: string, row?: { id: string }) => operation === 'delete' && row?.id === '1' })
    expect(labels()).toEqual(['Remove'])
    await view.setProps({ can: (operation: string) => operation !== 'delete' })
    expect(labels()).toEqual(['Read only', 'Change'])
    expect(view.find('tbody a, tbody button')).toBeNull()
  })

  it('updates Create as permission changes and keeps independent resource actions', async () => {
    const allowed = ref(false)
    const view = mountWith({
      'create-action': ({ target, can }) => h('button', { disabled: !can('create'), class: 'ov-create' }, target.name),
      'resource-action': () => h('button', 'Import'),
    }, { can: (operation: string) => operation !== 'create' || allowed.value })
    await flush()
    expect(view.find('.ov-create')).toBeNull()
    expect(view.text()).toContain('Import')
    allowed.value = true
    await flush()
    expect(view.find('.ov-create')?.textContent).toBe('test-route')
    expect(view.find<HTMLButtonElement>('.ov-create')?.disabled).toBe(false)
    expect(view.text()).not.toContain('Create')
    allowed.value = false
    await flush()
    expect(view.find('.ov-create')).toBeNull()
  })

  it('keeps a post-write warning and blocks the default delete after dialog reopen', async () => {
    const deleteRecord = vi.fn(async () => {
      throw Object.assign(new Error('Refresh failed after deletion.'), { postWrite: true, retryable: false })
    })
    const view = mountWith({}, { deleteRecord })
    const dialog = () => document.body.querySelector<HTMLElement>('[role="dialog"]')
    const button = (label: string) => [...(dialog()?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
      .find((item) => item.textContent?.trim() === label)

    await flush()
    view.find<HTMLButtonElement>('button[aria-label="Delete"]')?.click()
    await flush()
    button('Delete')?.click()
    await flush()

    expect(deleteRecord).toHaveBeenCalledOnce()
    expect(view.text()).toContain('The delete may have completed. Check the record before trying again.')
    expect(view.text()).toContain('Refresh failed after deletion.')
    expect(button('Delete')?.disabled).toBe(true)

    button('Cancel')?.click()
    await flush()
    expect(dialog()).toBeNull()
    view.find<HTMLButtonElement>('button[aria-label="Delete"]')?.click()
    await flush()

    expect(dialog()).not.toBeNull()
    expect(button('Delete')?.disabled).toBe(true)
    button('Delete')?.click()
    await flush()
    expect(deleteRecord).toHaveBeenCalledOnce()
  })
  it('gives a custom delete action the guarded mutation and current error', async () => {
    const remove = vi.fn().mockRejectedValue(Object.assign(new Error('Check the record'), { postWrite: true }))
    const view = mountWith({
      'row-actions-delete': ({ record, deleteRecord, deleteState }) => h('button', {
        'aria-label': 'Custom delete',
        'aria-disabled': deleteState.disabled,
        onClick: () => deleteRecord(record).catch(() => undefined),
      }, deleteState.error?.message ?? 'Remove'),
    }, { deleteRecord: remove })
    const control = () => view.find('[aria-label="Custom delete"]')!
    await flush()
    control().click()
    await flush()
    expect(control().textContent).toBe('Check the record')
    expect(control().getAttribute('aria-disabled')).toBe('true')
    control().click()
    await flush()
    expect(remove).toHaveBeenCalledOnce()
  })
})
