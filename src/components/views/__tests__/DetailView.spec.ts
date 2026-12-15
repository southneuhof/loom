import { afterEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { toast } from 'vue-sonner'
import { z } from 'zod'
import type { DetailViewControls, DetailViewReadyProps } from '../contracts'
import DetailView from '../DetailView.vue'
import Detail from '../../core/Detail.vue'
import { flush, mountCore } from '../../core/__tests__/harness'

const record = { id: 'r1', name: 'Admin' }
type Role = typeof record
const schema = z.object({ id: z.string(), name: z.string() })
const fields = { name: { label: 'Nama' } }
const detail = { schema, fields, data: record }
const actions = {
  updateRoute: ({ id }: Role) => ({ name: 'test-route', query: { edit: id } }),
  recordIdentity: ({ id }: Role) => id,
}

async function confirmDelete() {
  for (const area of ['header', '[role="dialog"]']) {
    const buttons = document.querySelectorAll<HTMLButtonElement>(`${area} button`)
    ;[...buttons].find(node => node.textContent?.trim() === 'Delete')!.click()
    await flush()
  }
}

afterEach(() => vi.restoreAllMocks())

describe('DetailView', () => {
  it('places controls in the header and respects the back label and target', async () => {
    const backTo = { name: 'test-route' }
    const view = mountCore(DetailView, { title: 'Role', detail, backTo }, {
      uiDefaults: { backLabel: 'Kembali' },
      slots: { controls: () => h('button', 'Ubah') },
    })
    await flush()
    expect(view.all('h1').map(node => node.textContent)).toEqual(['Role'])
    expect(view.find('a[aria-label="Kembali"]')?.getAttribute('href')).toBe(view.router.resolve(backTo).href)
    expect(view.find('header button')?.textContent).toBe('Ubah')
    expect(view.find('th[scope="row"]')?.textContent).toBe('Nama')
    expect(view.text()).toContain('Admin')
    expect(view.find('footer')).toBeNull()
    await view.setProps({ backTo: false })
    expect(view.find('[aria-label="Kembali"]')).toBeNull()
  })

  it.each(['value', 'body'])('loads one record for the %s slot and controls', async slot => {
    const result = Promise.withResolvers<Role>()
    const load = vi.fn(() => result.promise)
    const sourceGuard = { beforeLoad: vi.fn(), record: vi.fn() }
    const view = mountCore(DetailView, { detail: { schema, fields, id: record.id, load, sourceGuard: slot === 'value' ? sourceGuard : undefined } }, {
      slots: {
        loading: () => h('p', 'Loading role'),
        controls: ({ loading, record }: DetailViewControls<Role>) =>
          h('button', { disabled: loading }, `Edit ${record?.name}`),
        ...slot === 'value' ? {
          'value:name': ({ record, value }) => h('em', `${record.id} ${value}`),
        } : {
          body: ({ record, detail }: DetailViewReadyProps<Role>) => {
            expect(detail).not.toHaveProperty('load')
            return h('section', [h(Detail, { ...detail }), h('aside', record.name)])
          },
        },
      },
    })
    await flush()
    const edit = () => view.find<HTMLButtonElement>('header button')!
    expect(view.text()).toContain('Loading role')
    expect(edit().disabled).toBe(true)
    expect(view.find('table')).toBeNull()
    expect(load).toHaveBeenCalledOnce()
    result.resolve(record)
    await flush()
    expect(load).toHaveBeenCalledOnce()
    expect(edit().disabled).toBe(false)
    expect(edit().textContent).toBe('Edit Admin')
    expect(view.all('table')).toHaveLength(1)
    if (slot === 'value') {
      expect(sourceGuard.beforeLoad).toHaveBeenCalledOnce()
      expect(sourceGuard.record).toHaveBeenCalledExactlyOnceWith(record)
      expect(view.find('em')?.textContent).toBe('r1 Admin')
    } else {
      expect(view.find('section .is-detail tbody td:last-child')?.textContent).toBe('Admin')
      expect(view.find('aside')?.textContent).toBe('Admin')
    }
  })

  it('orders built-in and custom actions under a record title and returns after delete', async () => {
    const deleteRecord = vi.fn(async () => undefined)
    const view = mountCore(DetailView, {
      detail, ...actions, title: 'Fallback', backTo: '/roles', deleteRecord, can: () => true,
    }, {
      slots: {
        title: ({ record }: DetailViewControls<Role>) => record?.name,
        description: ({ record }: DetailViewControls<Role>) => record?.id,
        controls: () => h('button', 'Complete'),
      },
    })
    await flush()
    const labels = () => view.all('header a:not([aria-label="Back"]), header button').map(node => node.textContent?.trim())
    expect(view.find('h1')?.textContent?.trim()).toBe('Admin')
    expect(view.find('header p')?.textContent?.trim()).toBe('r1')
    expect(view.find('a[aria-label="Back"]')).not.toBeNull()
    expect(view.find('header a[href*="edit=r1"]')).not.toBeNull()
    expect(labels()).toEqual(['Edit', 'Delete', 'Complete'])
    await view.setProps({ can: (operation: string) => operation === 'update' })
    expect(labels()).toEqual(['Edit', 'Complete'])
    await view.setProps({ can: () => true })
    await confirmDelete()
    expect(deleteRecord).toHaveBeenCalledWith(record)
    await vi.waitFor(() => expect(view.router.currentRoute.value.path).toBe('/roles'))
  })

  it('reports failed navigation separately from write errors', async () => {
    const normalizeError = vi.fn(() => ({ message: 'Write failed' }))
    const deleteRecord = vi.fn(async () => undefined)
    const failure = vi.spyOn(toast, 'error').mockImplementation(() => '')
    const view = mountCore(DetailView, { detail, afterDeleteTo: '/overview', deleteRecord }, {
      adapters: { data: { normalizeError } },
    })
    await view.router.isReady()
    view.router.beforeEach(target => {
      if (target.path === '/overview') throw new Error('Destination could not load')
    })
    view.router.onError(() => undefined)
    await confirmDelete()
    expect(deleteRecord).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(failure).toHaveBeenCalledExactlyOnceWith('Destination could not load'))
    expect(normalizeError).not.toHaveBeenCalled()
  })

  it('returns the slot delete result without redirecting a replacement record', async () => {
    const pending = Promise.withResolvers<{ removed: string }>()
    let deletion: Promise<unknown> | undefined
    const view = mountCore(DetailView, {
      detail: { ...detail, id: record.id }, afterDeleteTo: '/overview', deleteRecord: () => pending.promise,
    }, {
      slots: {
        controls: ({ record, deleteRecord }: DetailViewControls<Role>) => h('button', {
          class: 'slot-delete',
          onClick: () => { if (record) deletion = deleteRecord?.(record) },
        }, 'Delete record'),
      },
    })
    await view.router.isReady()
    const replace = vi.spyOn(view.router, 'replace')
    await flush()
    view.find('.slot-delete')!.click()
    await view.setProps({ detail: { ...detail, id: 'second', data: { id: 'second', name: 'Second record' } } })
    pending.resolve({ removed: record.id })
    await expect(deletion).resolves.toEqual({ removed: record.id })
    expect(view.text()).toContain('Second record')
    expect(replace).not.toHaveBeenCalled()
  })

  it('uses browser history after delete when requested', async () => {
    const view = mountCore(DetailView, {
      ...actions, detail: { ...detail, id: record.id, resource: 'roles' }, backTo: 'history',
      deleteRecord: async () => undefined, can: (operation: string) => operation === 'delete',
    })
    const back = vi.spyOn(view.router, 'back').mockImplementation(() => undefined)
    await flush()
    await confirmDelete()
    expect(back).toHaveBeenCalledOnce()
  })
})
