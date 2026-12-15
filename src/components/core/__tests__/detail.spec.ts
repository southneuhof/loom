import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { z } from 'zod'
import Detail from '../Detail.vue'
import { defineDetail } from '../../../details/defineDetail'
import { flush, mountCore } from './harness'

const schema = z.object({ name: z.string(), rel_section_name: z.string() })
const fields = {
  name: { label: 'Nama' },
  section: { label: 'Ruas', emphasis: 'muted', read: (record: { rel_section_name: string }) => record.rel_section_name },
}
const record = { name: 'Admin', rel_section_name: 'Ruas 1' }

describe('Detail core', () => {
  it('renders externally controlled data with computed reads', async () => {
    const view = mountCore(Detail, { schema, fields, data: record })
    await flush()

    expect(view.all('table')).toHaveLength(1)
    expect(view.all('tr')).toHaveLength(2)
    expect(view.all('th[scope="row"]').map((node) => node.textContent)).toEqual(['Nama', 'Ruas'])
    expect(view.all('td[aria-hidden="true"]').map((node) => node.textContent)).toEqual([':', ':'])
    expect(view.all('td:not([aria-hidden])').map((node) => node.textContent)).toEqual(['Admin', 'Ruas 1'])
    expect(view.all('dt, dd')).toHaveLength(0)

    expect(view.all('td:not([aria-hidden])').map(cell => cell.classList.contains('text-on-surface-variant'))).toEqual([false, true])
    await view.setProps({ data: { ...record, name: 'Line one\nLine two' } })
    expect(view.find('td span.whitespace-pre-line')?.textContent).toBe('Line one\nLine two')
  })

  it('reuses a bound source for equivalent composite identities and refreshes the record', async () => {
    const load = vi.fn(async ({ id }: { id: { left: number; right: number } }) => ({ ...record, name: `Admin ${id.left}` }))
    const source = { key: 'admin', operation: 'detail', load }
    const view = mountCore(Detail, { schema, fields, id: { left: 7, right: 2 }, source })
    await vi.waitFor(() => expect(view.text()).toContain('Admin 7'))
    await view.setProps({ id: { right: 2, left: 7 } })
    expect(load).toHaveBeenCalledOnce()
    await view.exposed().refresh()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('reloads when the identity changes and cancels the pending request', async () => {
    const pending = Promise.withResolvers<typeof record>()
    const load = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ ...record, name: 'Kedua' })
    const view = mountCore(Detail, { schema, fields, id: 1, load })
    await flush()
    await view.setProps({ id: 2 })
    await flush()
    expect(load.mock.calls.map(([{ id }]) => id)).toEqual([1, 2])
    expect(load.mock.calls[0][0].signal.aborted).toBe(true)
    expect(view.text()).toContain('Kedua')

    pending.resolve(record)
    await flush()
    expect(view.text()).toContain('Kedua')
    expect(view.text()).not.toContain('Admin')
  })

  it('renders loading, missing, and error states', async () => {
    const pending = Promise.withResolvers<typeof record | undefined>()
    const loading = mountCore(Detail, { schema, fields, load: () => pending.promise })
    expect(loading.find('[role="progressbar"]')?.getAttribute('aria-label')).toBe('Loading…')
    pending.resolve(undefined)
    await flush()
    expect(loading.text()).toContain('Record not found.')

    const failing = mountCore(Detail, { schema, fields, load: vi.fn().mockRejectedValue(new Error('Gagal memuat')) })
    await flush(12)
    expect(failing.find('[role="alert"]')?.textContent).toContain('Gagal memuat')
  })

  it('renders registered renderers and slot overrides', async () => {
    const Chip = defineComponent({ props: { value: null }, setup: (props) => () => h('em', String(props.value)) })
    const withRenderer = mountCore(
      Detail,
      { schema, fields: { name: { label: 'Nama', renderer: 'chip' } }, data: record },
      { renderers: { display: { chip: Chip } } },
    )
    await flush()
    expect(withRenderer.find('td em')?.textContent).toBe('Admin')

    const withSlot = mountCore(
      Detail,
      { schema, fields, data: record },
      { slots: { 'value:name': (scope) => h('strong', String(scope.value)) } },
    )
    await flush()
    expect(withSlot.find('td strong')?.textContent).toBe('Admin')
  })

  it('renders sections inside one table', async () => {
    const defined = defineDetail({
      schema,
      fields,
      sections: [
        { title: 'Identity', fields: ['name'] },
        { title: 'Assignment', description: 'Operational zone', fields: ['section'] },
      ],
    })
    const view = mountCore(Detail, { ...defined, data: record })
    await flush()

    expect(view.all('table')).toHaveLength(1)
    expect(view.all('th[scope="colgroup"]').map((node) => node.textContent)).toEqual(['Identity', 'AssignmentOperational zone'])
    expect(view.all('th[scope="row"]').map((node) => node.textContent)).toEqual(['Nama', 'Ruas'])
  })
})
