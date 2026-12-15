import type { RecordIdentity, RecordIdentityValue } from '../contracts/load'
import { stableToken } from '../query/keys'

function isRecordIdentity(value: unknown): value is RecordIdentity {
  const scalar = (part: unknown): part is RecordIdentityValue => typeof part === 'string' || typeof part === 'number' && Number.isFinite(part)
  if (scalar(value)) return true
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const parts = Object.values(value)
  return parts.length > 0 && parts.every(scalar)
}

export function checkIdentityValue(resource: string, operation: string, value: unknown): asserts value is RecordIdentity {
  if (!isRecordIdentity(value)) throw new Error(`[loom] Resource "${resource}" identity "${operation}" is malformed.`)
}

export function resolveIdentity<TRecord, TId extends RecordIdentity>(resource: string, identity: (record: TRecord) => TId, record: TRecord, operation: string): TId {
  const id = identity(record)
  checkIdentityValue(resource, operation, id)
  return id
}

export function sameIdentity(left: unknown, right: RecordIdentity): boolean {
  return isRecordIdentity(left) && stableToken(left) === stableToken(right)
}
