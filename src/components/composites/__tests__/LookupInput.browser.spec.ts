import { describe, expect, it, vi } from 'vitest'
import type { RecordLoadContext } from '../../../contracts'
import { defineTable } from '../../../tables/defineTable'
import type { TableColumnContext } from '../../../tables/contracts'
import { frame } from '../../inputs/__tests__/harness'
import { mountLookup, optionSchema, options, type Option } from './lookupHarness'

const loadOptions = () => ({ data: options, meta: { total: 2, page: 1, pageSize: 5 } })

function rowNamed(view: ReturnType<typeof mountLookup>, name: string) {
  return [...view.dialog()!.querySelectorAll<HTMLElement>('tbody tr')].find((row) => row.textContent?.includes(name))!
}

describe('LookupInput real dialog', () => {
  it('selects a named record through the dialog and commits its scalar ID', async () => {
    const loadDetail = vi.fn(async () => options[0])
    const view = mountLookup({ loadDetail })
    await frame()
    expect(view.display()).toBe('Select')

    view.open()
    await frame()
    expect(view.dialog()!.querySelector('table')).not.toBeNull()
    expect(view.dialog()!.textContent).toContain('Select record')
    expect(view.dialog()!.textContent).toContain('Choose a record from the list to fill this field.')

    rowNamed(view, 'Option two').click()
    await frame()
    view.save().click()
    await frame()

    expect(view.model.value).toBe('two')
    expect(view.display()).toContain('Option two')
    expect(loadDetail).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(document.body.querySelector('[role="dialog"]')).toBeNull())
  })

  it('keeps nested table context ahead of LookupInput context', async () => {
    type LookupContext = { workspaceId: string }
    const contextualTable = {
      ...defineTable({
        schema: optionSchema,
        columns: {
          name: ({ context }: TableColumnContext<LookupContext>) => ({ read: () => context.workspaceId }),
        },
      }),
      context: { workspaceId: 'Table local' },
    }
    const view = mountLookup({ table: contextualTable, context: { workspaceId: 'Input outer' }, open: true })
    await frame()

    expect(view.dialog()!.textContent).toContain('Table local')
    expect(view.dialog()!.textContent).not.toContain('Input outer')
  })

  it('does not open or change the model while disabled', async () => {
    const view = mountLookup({ disabled: true, multi: true, model: [options[0]] })
    await frame()

    expect(view.host.textContent).toContain('Option one')
    expect(view.host.querySelector('[aria-label="Remove selected record"]')).toBeNull()
    view.open()
    await frame()

    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(view.model.value).toEqual([options[0]])
  })

  it('renders pagination from explicit source metadata', async () => {
    const view = mountLookup({
      load: () => ({
        data: options,
        meta: { total: 11, page: 1, pageSize: 5, totalPage: 3 },
      }),
    })
    await frame()

    view.open()
    await frame()

    expect(view.dialog()!.textContent).toContain('1 / 3')
    expect(view.dialog()!.textContent).toContain('Showing data 1–2 out of 11')
  })

  it.each([
    ['Option one', null, 'Select'],
    ['Option two', 'two', 'Option two'],
  ] as const)('preserves the choice of %s when committed detail hydration finishes later', async (row, model, display) => {
    const detail = Promise.withResolvers<Option>()
    const view = mountLookup({
      model: 'one',
      loadDetail: () => detail.promise,
    })
    await frame()

    view.open()
    await frame()
    rowNamed(view, row).click()
    await frame()
    detail.resolve(options[0]!)
    await frame()
    view.save().click()
    await frame()

    expect(view.model.value).toBe(model)
    expect(view.display()).toBe(display)
  })

  it('aborts canceled staging and hydrates the committed value after reopening', async () => {
    const firstDetail = Promise.withResolvers<Option>()
    const secondDetail = Promise.withResolvers<Option>()
    const signals: AbortSignal[] = []
    const loadDetail = ({ signal }: { signal: AbortSignal }) => {
      signals.push(signal)
      return signals.length === 1 ? firstDetail.promise : secondDetail.promise
    }
    const view = mountLookup({ model: 'one', loadDetail })
    await frame()

    view.open()
    await frame()
    rowNamed(view, 'Option two').click()
    await frame()
    const close = [...view.dialog()!.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.getAttribute('aria-label') === 'Close')
    if (!close) throw new Error('Lookup dialog did not render its close action.')
    close.click()
    await frame()
    expect(signals[0]?.aborted).toBe(true)

    view.open()
    await frame()
    expect(signals).toHaveLength(2)
    secondDetail.resolve(options[0]!)
    await frame()
    expect(view.display()).toContain('Option one')
    view.save().click()
    await frame()

    expect(view.model.value).toBe('one')
  })

  it('keeps a parent replacement when older detail and staged work resolve', async () => {
    const firstDetail = Promise.withResolvers<Option>()
    const secondDetail = Promise.withResolvers<Option>()
    const loadDetail = vi.fn(({ id }: { id: unknown }) => id === 'one' ? firstDetail.promise : secondDetail.promise)
    const view = mountLookup({
      model: 'one',
      data: [...options, { id: 'three', name: 'Option three' }],
      loadDetail,
    })
    await frame()

    view.open()
    await frame()
    rowNamed(view, 'Option three').click()
    await frame()
    view.model.value = 'two'
    await frame()
    firstDetail.resolve(options[0]!)
    secondDetail.resolve(options[1]!)
    await frame()
    view.save().click()
    await frame()

    expect(view.model.value).toBe('two')
    expect(view.display()).toContain('Option two')
    expect(loadDetail.mock.calls.map(([context]) => context.id)).toEqual(['one', 'two'])
  })

  it('revalidates an already displayed scalar under the new remote context', async () => {
    const loadDetail = vi.fn(async ({ id }: { id: unknown }) => options.find((item) => item.id === id))
    const view = mountLookup({
      model: 'one',
      load: loadOptions,
      loadDetail,
    })
    await frame()
    expect(view.display()).toContain('Option one')

    view.setProps({ searchParameters: { divisionId: 'south' } })
    await frame()

    expect(loadDetail).toHaveBeenCalledTimes(2)
    expect(loadDetail.mock.calls[1]?.[0].searchParameters).toEqual({ divisionId: 'south' })
    expect(view.model.value).toBe('one')
  })

  it.each([
    ['missing', undefined],
    ['mismatched', options[1]],
  ])('clears a remote scalar when new-context detail is %s', async (_, detail) => {
    const view = mountLookup({
      model: 'one',
      load: loadOptions,
      loadDetail: async ({ searchParameters }) => searchParameters?.divisionId ? detail : options[0],
    })
    await frame()
    expect(view.display()).toBe('Option one')

    view.setProps({ searchParameters: { divisionId: 'south' } })
    await frame()
    expect(view.model.value).toBeNull()
  })

  it('preserves a scalar when new-context detail fails and exposes the error', async () => {
    const loadDetail = async ({ searchParameters }: RecordLoadContext) => {
      if (searchParameters?.divisionId) throw new Error('Detail unavailable')
      return options[0]
    }
    const view = mountLookup({
      model: 'one',
      load: loadOptions,
      loadDetail,
    })
    await frame()

    view.setProps({ searchParameters: { divisionId: 'south' } })
    await frame()
    view.open()
    await frame()

    expect(view.model.value).toBe('one')
    expect(view.dialog()!.querySelector('[role="alert"]')?.textContent).toContain('Detail unavailable')
  })

  it.each([
    { multi: false, model: 'one', cleared: null },
    { multi: true, model: [options[0]], cleared: [], loadDetail: async () => options[0] },
  ])('clears a stale remote selection with multi set to $multi', async ({ cleared, ...props }) => {
    const view = mountLookup({ ...props, load: loadOptions })
    await frame()

    view.setProps({ searchParameters: { divisionId: 'south' } })
    await frame()
    expect(view.model.value).toEqual(cleared)
  })

  it('prunes static multi values by identity and retains the selected record', async () => {
    const first = { ...options[0]!, note: 'remove' }
    const second = { ...options[1]!, note: 'keep' }
    const view = mountLookup({ model: [first, second], multi: true })
    await frame()

    view.setProps({ data: [options[1]] })
    await frame()

    expect(view.model.value).toEqual([second])
    expect(view.model.value).toMatchObject([{ note: 'keep' }])
  })

  it('keeps or clears a static scalar by current data membership', async () => {
    const view = mountLookup({ model: 'one' })
    await frame()

    view.setProps({ data: [{ ...options[0]!, name: 'Updated option one' }] })
    await frame()
    expect(view.model.value).toBe('one')

    view.setProps({ data: [options[1]!] })
    await frame()
    expect(view.model.value).toBeNull()
  })

  it('keeps a parent supplied scalar when its external context changes in the same update', async () => {
    const view = mountLookup({
      model: 'one',
      load: async ({ searchParameters }) => ({
        data: searchParameters?.divisionId === 'south' ? [options[1]] : [options[0]],
        meta: { total: 1, page: 1, pageSize: 5 },
      }),
      loadDetail: async ({ id }) => options.find((item) => item.id === id),
    })
    await frame()

    view.setProps({ searchParameters: { divisionId: 'south' } })
    view.model.value = 'two'
    await frame()

    expect(view.model.value).toBe('two')
  })

  it('does not invalidate committed values for internal dialog search changes', async () => {
    const view = mountLookup({
      model: 'one',
      load: loadOptions,
      loadDetail: async ({ id }) => options.find((item) => item.id === id),
    })
    await frame()

    view.open()
    await frame()
    const search = view.dialog()!.querySelector<HTMLInputElement>('input[placeholder="Search..."]')!
    search.value = 'two'
    search.dispatchEvent(new Event('input', { bubbles: true }))
    await frame()

    expect(view.model.value).toBe('one')
  })

  it('revalidates source mode changes and keeps only one active source', async () => {
    const load = vi.fn(async () => ({ data: [options[1]], meta: { total: 1, page: 1, pageSize: 5 } }))
    const view = mountLookup({ model: 'one' })
    await frame()

    view.setProps({ data: undefined, load })
    await frame()

    expect(load).not.toHaveBeenCalled()
    expect(view.model.value).toBeNull()
    view.open()
    await frame()
    expect(rowNamed(view, 'Option two')).toBeDefined()
    expect(load).toHaveBeenCalledOnce()
  })
})
