import { describe, expect, it, vi } from 'vitest'
import { toRaw } from 'vue'
import { z } from 'zod/v4'
import type { FormFieldContext } from '../../../forms/contracts'
import type { TableColumnContext } from '../../../tables/contracts'
import { defineForm } from '../../../forms/defineForm'
import { defineTable } from '../../../tables/defineTable'
import { frame, mountInput } from '../../inputs/__tests__/harness'
import TableInput from '../form-inputs/TableInput.vue'

type Row = { id: string; name: string }

const rowSchema = z.object({ id: z.string(), name: z.string() })
const inputSchema = z.object({ id: z.string(), label: z.string() }).transform(({ id, label }) => ({ id, name: label }))
const table = defineTable({ schema: rowSchema, columns: { name: { label: 'Name' } } })
const form = defineForm({ schema: inputSchema, fields: { label: { renderer: 'text', label: 'Row name' } } })
const toDraft = (row: Row) => ({ id: row.id, label: row.name })

describe('TableInput row editor', () => {
  it('keeps row edit sessions separate and commits parsed output to the matching row', async () => {
    const first: Row = { id: 'one', name: 'First' }
    const second: Row = { id: 'two', name: 'Second' }
    const view = mountInput(TableInput, { model: [first, second], props: { table, form, toDraft, reorderable: true, rowKey: 'id' } })
    const { host } = view

    await frame()
    expect(host.textContent).toContain('First')
    expect(host.textContent).toContain('Second')

    host.querySelectorAll<HTMLButtonElement>('[aria-label="Edit row"]')[0]!.click()
    await frame()
    const firstDialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!
    const firstInput = firstDialog.querySelector<HTMLInputElement>('input')!
    expect(firstInput.value).toBe('First')
    firstInput.value = 'Changed first'
    firstInput.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: 'Changed first' }))
    await frame()
    firstDialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
    await frame()

    expect(view.model.value).toEqual([{ id: 'one', name: 'Changed first' }, second])
    expect(toRaw(view.model.value[0])).not.toBe(first)
    expect(first).toEqual({ id: 'one', name: 'First' })
    expect(host.textContent).toContain('Changed first')
    await vi.waitFor(() => expect(document.body.querySelector('[role="dialog"]')).toBeNull())

    host.querySelectorAll<HTMLButtonElement>('[aria-label="Edit row"]')[1]!.click()
    await frame()
    const secondDialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!
    expect(secondDialog.querySelector<HTMLInputElement>('input')?.value).toBe('Second')

    view.setProps({ disabled: true })
    await frame()
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(host.querySelector('[aria-label="Edit row"]')).toBeNull()
    expect(host.querySelector('[aria-label="Delete row"]')).toBeNull()
    expect(host.textContent).not.toContain('Add')
    expect(view.model.value).toEqual([{ id: 'one', name: 'Changed first' }, second])
  })

  it.each([
    { nested: false, tableName: 'Input outer', formName: 'Input outer' },
    { nested: true, tableName: 'Table local', formName: 'Form local' },
  ])('uses table and form context (nested=$nested)', async ({ nested, tableName, formName }) => {
    type WorkspaceContext = { workspaceId: string }
    const contextualTable = defineTable({
      schema: rowSchema,
      columns: {
        name: ({ context }: TableColumnContext<WorkspaceContext>) => ({ read: (row: Row) => `${context.workspaceId}: ${row.name}` }),
      },
    })
    const contextualForm = defineForm({
      schema: inputSchema,
      fields: {
        label: ({ context }: FormFieldContext<{ id: string; label: string }, WorkspaceContext>) => ({
          renderer: 'text' as const,
          label: `${context.workspaceId} row`,
          props: { placeholder: context.workspaceId },
        }),
      },
    })
    const view = mountInput(TableInput, {
      model: [{ id: 'one', name: 'First' }],
      props: {
        table: nested ? { ...contextualTable, context: { workspaceId: 'Table local' } } : contextualTable,
        form: nested ? { ...contextualForm, context: { workspaceId: 'Form local' } } : contextualForm,
        context: { workspaceId: 'Input outer' },
        toDraft,
      },
    })
    await frame()
    expect(view.host.textContent).toContain(`${tableName}: First`)
    view.click('Edit row')
    await frame()

    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.querySelector('label')?.textContent).toContain(`${formName} row`)
    expect(dialog.querySelector('input')?.placeholder).toBe(formName)
  })
})
