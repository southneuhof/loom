import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'
import CheckboxGroupInput from '../CheckboxGroupInput.vue'
import RadioGroupInput from '../RadioGroupInput.vue'
import SelectInput from '../SelectInput.vue'
import { defineResource, useResource, type CollectionLoadContext } from '../../..'
import { mountInput } from './harness'
import { createFrameworkQueryClient } from '../../../query/client'

afterEach(() => vi.restoreAllMocks())

describe('explicit option sources', () => {
  const a = { id: 1, name: 'A' }
  const b = { id: 2, name: 'B' }
  const c = { id: 3, name: 'C' }

  it('preserves boolean radio defaults and user choices without string conversion', async () => {
    const touch = vi.fn()
    const mounted = mountInput<boolean | undefined>(RadioGroupInput, {
      model: undefined,
      props: {
        data: [{ id: false, name: 'No' }, { id: true, name: 'Yes' }],
        defaultValue: false,
        'onValidation:touch': touch,
      },
    })
    await mounted.flush()
    expect(mounted.model.value).toBe(false)
    expect(touch).not.toHaveBeenCalled()
    mounted.host.querySelectorAll<HTMLElement>('[role="radio"]')[1]?.click()
    await mounted.flush()
    expect(mounted.model.value).toBe(true)
    mounted.host.querySelectorAll<HTMLElement>('[role="radio"]')[0]?.click()
    await mounted.flush()
    expect(mounted.model.value).toBe(false)
    expect(touch).toHaveBeenCalledTimes(2)
  })

  it('passes standard collection context to a resource list action', async () => {
    const load = vi.fn(async (_context: CollectionLoadContext<Record<string, never>>) => ({ data: [a] }))
    const searchParameters = { active: true }
    const mounted = mountInput(CheckboxGroupInput, {
      model: [], props: { source: { key: 'test-options', operation: 'list', load }, searchParameters },
    })
    await mounted.flush()
    expect(load).toHaveBeenCalledOnce()
    expect(load.mock.calls[0][0]).toMatchObject({ query: {}, searchParameters, signal: expect.any(AbortSignal) })
  })

  it('reports a failed option read while the control is disabled', async () => {
    const load = vi.fn(async () => {
      throw new Error('Options are unavailable.')
    })
    const toastError = vi.spyOn(toast, 'error').mockImplementation(() => '')
    const mounted = mountInput(SelectInput, {
      model: 'selected',
      props: { load, disabled: true, searchable: false },
      queryClient: createFrameworkQueryClient({ retry: 0 }),
    })

    await vi.waitFor(() => expect(load).toHaveBeenCalledOnce())
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledOnce())

    expect(toastError).toHaveBeenCalledWith('Options are unavailable.')
  })

  it('handles a failed source-change refresh without an unhandled rejection', async () => {
    const initialLoad = vi.fn(async () => [{ id: '1', name: 'Current' }])
    const replacementLoad = vi.fn(async () => {
      throw new Error('Replacement options are unavailable.')
    })
    const toastError = vi.spyOn(toast, 'error').mockImplementation(() => '')
    const mounted = mountInput(RadioGroupInput, {
      model: 'selected',
      props: { load: initialLoad, namespace: 'option-source-change' },
      queryClient: createFrameworkQueryClient({ retry: 0 }),
    })
    await vi.waitFor(() => {
      expect(initialLoad).toHaveBeenCalledOnce()
      expect(mounted.host.textContent).toContain('Current')
    })

    mounted.setProps({ load: replacementLoad })
    await mounted.flush()
    await vi.waitFor(() => {
      expect(replacementLoad).toHaveBeenCalledOnce()
      expect(toastError).toHaveBeenCalledOnce()
      expect(mounted.host.textContent).toContain('Replacement options are unavailable.')
    })

    expect(toastError).toHaveBeenCalledWith('Replacement options are unavailable.')
  })

  it('preserves controlled checkbox values and treats signed zeros as distinct choices', async () => {
    const positive = { id: 0, name: 'Positive zero' }
    const negative = { id: -0, name: 'Negative zero' }
    const mounted = mountInput(CheckboxGroupInput, { model: [a, b, negative], props: { data: [a, b, c, positive, negative] } })
    const inputs = mounted.host.querySelectorAll<HTMLButtonElement>('[role="checkbox"]')
    expect(inputs[3].getAttribute('aria-checked')).toBe('false')
    expect(inputs[4].getAttribute('aria-checked')).toBe('true')

    inputs[2].click()
    await mounted.flush()
    expect(mounted.model.value).toEqual([a, b, negative, c])

    inputs[0].click()
    await mounted.flush()
    expect(mounted.model.value).toEqual([b, negative, c])

    mounted.model.value = [a, negative]
    await mounted.flush()
    inputs[3].click()
    await mounted.flush()
    expect(mounted.model.value).toEqual([a, negative, positive])

    mounted.setProps({ data: [a, b, c, positive] })
    await mounted.flush()
    expect(mounted.model.value).toEqual([a, positive])
  })

  it('maps new checkbox values through uniqueIDAs without changing existing fields', async () => {
    const existing = { choiceId: 1, note: 'keep' }
    const mounted = mountInput(CheckboxGroupInput, {
      model: [existing],
      props: { data: [a, b], uniqueIDAs: 'choiceId' },
    })
    mounted.host.querySelectorAll<HTMLButtonElement>('[role="checkbox"]')[1]
      .dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await mounted.flush()
    expect(mounted.model.value).toEqual([existing, { name: 'B', choiceId: 2 }])
  })

  it('prunes only missing static checkbox identities and keeps each selected record', async () => {
    const first = { id: 1, name: 'A', note: 'first' }
    const second = { choiceId: 2, name: 'B', note: 'second' }
    const mounted = mountInput(CheckboxGroupInput, {
      model: [{ choiceId: 1, name: 'A', note: 'first' }, second],
      props: { data: [first, b], uniqueIDAs: 'choiceId' },
    })

    mounted.setProps({ data: [b, c], uniqueIDAs: 'choiceId' })
    await mounted.flush()

    expect(mounted.model.value).toEqual([second])
  })

  it('reconciles static Select values by transformed identity and leaves view changes alone', async () => {
    const touch = vi.fn()
    const onSelect = vi.fn()
    const mounted = mountInput(SelectInput, {
      model: 2,
      props: {
        data: [a, b],
        transform: { id: 'key', name: 'caption' },
        pick: 'key',
        view: 'caption',
        searchable: false,
        onSelect,
        'onValidation:touch': touch,
      },
    })

    mounted.setProps({ transform: { id: 'key', name: 'label' }, view: 'label' })
    await mounted.flush()
    expect(mounted.model.value).toBe(2)

    mounted.setProps({ data: [{ id: 2, name: 'Updated' }] })
    await mounted.flush()
    expect(mounted.model.value).toBe(2)

    mounted.setProps({ data: [c] })
    await mounted.flush()
    expect(mounted.model.value).toBeNull()
    expect(onSelect).not.toHaveBeenCalled()
    expect(touch).not.toHaveBeenCalled()
  })

  it('clears a missing static radio value without touch and still touches a user choice', async () => {
    const touch = vi.fn()
    const mounted = mountInput(RadioGroupInput, {
      model: 'north',
      props: {
        data: [{ id: 'north', name: 'North' }, { id: 'south', name: 'South' }],
        'onValidation:touch': touch,
      },
    })

    mounted.setProps({ data: [{ id: 'north', name: 'Updated North' }, { id: 'south', name: 'South' }] })
    await mounted.flush()
    expect(mounted.model.value).toBe('north')

    mounted.setProps({ data: [{ id: 'south', name: 'South' }] })
    await mounted.flush()
    expect(mounted.model.value).toBeUndefined()
    expect(touch).not.toHaveBeenCalled()

    mounted.host.querySelector<HTMLElement>('[role="radio"]')?.click()
    await mounted.flush()
    expect(mounted.model.value).toBe('south')
    expect(touch).toHaveBeenCalledOnce()
  })

  const selected = { id: 'selected', name: 'Selected' }
  const north = { divisionId: 'north' }
  const south = { divisionId: 'south' }
  const options = (item = selected) => vi.fn(async () => ({ data: [item], meta: { total: 1, page: 1, pageSize: 10 } }))
  const controls = [
    { control: 'Select', component: SelectInput, model: selected.id, empty: null },
    { control: 'Radio', component: RadioGroupInput, model: selected.id, empty: undefined },
    { control: 'Checkbox', component: CheckboxGroupInput, model: [selected], empty: [] },
  ]

  it.each(controls)('clears $control after an owner change with the same namespace and options', async ({ component, model, empty }) => {
    const load = options()
    const view = mountInput(component, {
      model, props: { load, resource: 'owner', namespace: 'same', searchParameters: north, searchable: false },
    })
    await vi.waitFor(() => expect(view.host.textContent).toContain('Selected'))
    view.setProps({ resource: 'new-owner' })
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2))
    expect(view.model.value).toEqual(empty)
  })

  it.each(controls)('preserves off-page $control values until the context changes, then skips defaults', async ({ component, model, empty }) => {
    const load = options({ id: 'default', name: 'Default' })
    const view = mountInput(component, {
      model, props: { load, searchParameters: north, defaultValue: 'default', defaultToFirst: true, searchable: false },
    })
    await vi.waitFor(() => expect(load).toHaveBeenCalledOnce())
    await view.flush()
    expect(view.model.value).toEqual(model)
    view.setProps({ searchParameters: south })
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2))
    await view.flush()
    expect(view.model.value).toEqual(empty)
  })

  it('invalidates only resource-owned options, including when no input is mounted', async () => {
    const queryClient = createFrameworkQueryClient({ retry: 0, staleTime: Infinity })
    const roles = defineResource({ key: 'roles-option-cache', identity: (record: typeof selected) => record.id })
    let roleName = 'Admin'
    const loadRoles = vi.fn(async () => ({ data: [{ id: selected.id, name: roleName }] }))
    const loadTeams = options({ id: 'team', name: 'Operations' })
    const standalone = options({ id: 'other', name: 'Standalone' })
    const select = (model: string, props: object) => mountInput(SelectInput, {
      model, props: { ...props, searchable: false }, queryClient,
    })
    const mountRoles = () => select(selected.id, { source: { key: roles.key, operation: 'list', load: loadRoles } })
    const active = mountRoles()
    const team = select('team', { source: { key: 'teams-option-cache', operation: 'list', load: loadTeams } })
    const other = select('other', { load: standalone, namespace: 'standalone-options' })
    const controlled = select('static', { data: [{ id: 'static', name: 'Static role' }] })
    await vi.waitFor(() => {
      expect(active.host.textContent).toContain('Admin')
      expect(team.host.textContent).toContain('Operations')
      expect(other.host.textContent).toContain('Standalone')
    })

    roleName = 'Administrator'
    await active.app.runWithContext(() => useResource(roles)).invalidate()
    await vi.waitFor(() => expect(active.host.textContent).toContain('Administrator'))
    expect(loadRoles).toHaveBeenCalledTimes(2)
    expect(active.model.value).toBe(selected.id)
    expect(team.model.value).toBe('team')
    expect(other.model.value).toBe('other')
    expect(controlled.model.value).toBe('static')
    expect(controlled.host.textContent).toContain('Static role')

    active.cleanup()
    roleName = 'Senior administrator'
    await team.app.runWithContext(() => useResource(roles)).invalidate(selected.id)
    const reopened = mountRoles()
    await vi.waitFor(() => expect(reopened.host.textContent).toContain('Senior administrator'))
    expect(reopened.model.value).toBe(selected.id)
    expect(loadRoles).toHaveBeenCalledTimes(3)
    expect(loadTeams).toHaveBeenCalledOnce()
    expect(standalone).toHaveBeenCalledOnce()
  })

  it('falls back to an instance namespace when a shared namespace is removed', async () => {
    const load = options()
    const queryClient = createFrameworkQueryClient({ retry: 0, staleTime: Infinity })
    const props = { load, resource: 'shared-resource', namespace: 'shared', searchable: false }
    const mount = () => mountInput(SelectInput, { model: selected.id, props, queryClient })
    const first = mount()
    const second = mount()
    await vi.waitFor(() => {
      expect(first.host.textContent).toContain('Selected')
      expect(second.host.textContent).toContain('Selected')
    })
    expect(load).toHaveBeenCalledOnce()
    first.setProps({ namespace: undefined })
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2))
    expect(first.model.value).toBeNull()
    expect(second.model.value).toBe(selected.id)
  })

  it('reloads radio options when the loader changes', async () => {
    const view = mountInput(RadioGroupInput, { model: selected.id, props: { load: options() } })
    await vi.waitFor(() => expect(view.host.textContent).toContain('Selected'))
    view.setProps({ load: options({ id: 'new', name: 'New option' }) })
    await vi.waitFor(() => expect(view.host.textContent).toContain('New option'))
    expect(view.model.value).toBeUndefined()
    expect(view.host.textContent).not.toContain('Selected')
  })

  it.each([
    { control: 'number to string', component: SelectInput, before: 1, after: '1' },
    { control: 'record to ID array', component: CheckboxGroupInput, before: [selected], after: [selected.id] },
  ])('preserves an authoritative $control replacement in the same update', async ({ component, before, after }) => {
    const load = vi.fn(async () => ({ data: [a] }))
    const view = mountInput<unknown>(component, { model: before, props: { load, searchParameters: north } })
    view.model.value = after
    view.setProps({ searchParameters: south })
    await view.flush()
    expect(view.model.value).toEqual(after)
  })

  it('keeps simultaneous Select replacements but clears stale identities on later transforms', async () => {
    const view = mountInput<typeof selected | string>(SelectInput, {
      model: selected, props: { load: options(), searchParameters: north, pick: 'id', asWhole: true, transform: { name: 'label' }, searchable: false },
    })
    view.model.value = selected.id
    view.setProps({ searchParameters: south, asWhole: false, transform: { name: 'caption' } })
    await view.flush()
    expect(view.model.value).toBe(selected.id)
    view.setProps({ transform: { id: 'key' } })
    await view.flush()
    expect(view.model.value).toBeNull()
  })
})
