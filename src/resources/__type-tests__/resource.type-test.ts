import { z } from 'zod'
import { defineDetail, defineResource, defineTable, useResource } from '../../index'
import type { Source, CollectionLoadContext, CollectionResult } from '../../index'

type Row = { id: number; name: string }
const schema = z.object({ name: z.string() })
const table = defineTable<Row>({ columns: { name: { read: row => row.name } } })
const detail = defineDetail<Row>({ fields: { name: { read: row => row.name } } })
export const source: Source<CollectionLoadContext, CollectionResult<Row>> = {
  key: 'rows',
  operation: 'directory',
  load: () => ({ data: [{ id: 1, name: 'One' }] }),
}

const rows = defineResource({
  key: source.key,
  identity: (row: Row) => row.id,
  fields: { name: { label: 'Name', input: { renderer: 'text' } } },
  list: { permission: null, ...table, load: source.load },
  detail: { permission: null, ...detail, load: ({ id }) => ({ id, name: 'One' }) },
  update: {
    permission: null,
    schema,
    fields: ['name'],
    load: ({ id }) => ({ id, name: 'One' }),
    submit: (input: z.output<typeof schema>, { id }) => ({ id, ...input }),
  },
  actions: {
    rename: {
      permission: null,
      run: (id: number, name: string) => ({ id, name }),
    },
  },
})

export function verifyResourceTypes() {
  const { commands, deleteRecord, invalidate } = useResource(rows)
  const renamed: Promise<Row> = commands.rename.run(1, 'Updated')
  void deleteRecord({ id: 1, name: 'One' })
  void invalidate(1)
  return renamed
}
