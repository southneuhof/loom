import { describe, expect, it, vi } from 'vitest'
import { frame, mountInput } from './harness'
import { z } from 'zod/v4'
import { page, userEvent } from 'vitest/browser'
import { createFrameworkQueryClient } from '../../../query/client'
import { defineForm } from '../../../forms/defineForm'
import Form from '../../core/Form.vue'

describe('TimeInput form confirmation', () => {
  it('validates the confirmed time without reopening the picker', async () => {
    const submitted = vi.fn(async (value: { time: string }) => value)
    const updates: Array<{ time: string }> = []
    const definition = defineForm({
      schema: z.object({ time: z.string().min(1, 'Choose a time.') }),
      fields: { time: { renderer: 'time' } },
      submit: submitted,
    })
    const { host, model } = mountInput(Form, {
      model: { time: '' },
      props: { ...definition },
      onUpdate: value => updates.push(value),
      queryClient: createFrameworkQueryClient({ retry: 0, staleTime: 0 }),
    })
    await frame()

    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await vi.waitFor(() => expect(host.textContent).toContain('Choose a time.'))

    const trigger = page.getByRole('button', {name: 'Choose time'})
    await trigger.click()
    const dialog = page.getByRole('dialog', {name: 'Select time'})
    const updateCount = updates.length

    await dialog.getByRole('button', {name: /keyboard/i}).click()
    await userEvent.fill(dialog.getByRole('textbox', {name: /hour/i}), '09')
    await userEvent.fill(dialog.getByRole('textbox', {name: /minute/i}), '30')
    expect(model.value.time).toBe('')
    expect(updates).toHaveLength(updateCount)

    await dialog.getByRole('button', {name: 'OK', exact: true}).click()
    await frame()

    const confirmed = updates.at(-1)?.time
    expect(confirmed).toBe('09:30:00')
    expect([...host.querySelectorAll('p')].some((message) => message.textContent?.trim() === 'Choose a time.')).toBe(false)

    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await vi.waitFor(() => expect(submitted).toHaveBeenCalledOnce())
    expect(submitted.mock.calls[0]?.[0]).toEqual({ time: confirmed })
  })
})
