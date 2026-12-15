import { describe, expect, it } from 'vitest'
import { collectionKey, isSameKey, recordKey, resourceOptionsKey } from '../keys'

describe('query identities', () => {
  it.each([
    ['collections', collectionKey], ['resource options', resourceOptionsKey],
  ] as const)('normalizes filters and isolates independent reads for %s', (_, key) => {
    const input = { resource: 'roles', operation: 'dataset', namespace: 'picker', searchParameters: { active: true } }
    const query = { page: 1, pageSize: 5, filters: [{ active: true, scope: 'team' }] }
    const first = key({ ...input, query })
    for (const search of [undefined, null, '']) {
      const reordered = { search, filters: [{ scope: 'team', active: true }], pageSize: 5, page: 1 }
      expect(isSameKey(first, key({ ...input, query: reordered }))).toBe(true)
    }
    for (const change of [
      { resource: 'users' }, { namespace: 'other' }, { operation: 'assigned' }, { searchParameters: { active: false } },
      { query: { ...query, page: 2 } }, { query: { ...query, pageSize: 10 } }, { query: { ...query, search: 'manager' } },
      { query: { ...query, active: true }, searchParameters: {} },
    ]) {
      expect(key({ ...input, query, ...change }), JSON.stringify(change)).not.toEqual(first)
    }
  })

  it('separates record IDs by value and type, variant and namespace', () => {
    const input = { resource: 'roles', id: 1, variant: 'display', namespace: 'detail' } as const
    for (const change of [{ id: 2 }, { id: '1' }, { variant: 'form' }, { namespace: 'other' }] as const) {
      expect(recordKey({ ...input, ...change })).not.toEqual(recordKey(input))
    }
  })
})
