import type { RecordIdentity, RecordIdentityValue } from '../contracts/load'
import { stableValue } from '../query/keys'
import type { IdentityRecord, ResourceIdentityFunction, ResourceIdentityValue } from './operations'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isScalarValue(value: unknown): value is RecordIdentityValue {
  return typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))
}

/** Checks one resolved identity value; keeps `0` and `''` valid. */
export function isRecordIdentity(value: unknown): value is RecordIdentity {
  if (isScalarValue(value)) return true
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const entries = Object.values(value)
  return entries.length > 0 && entries.every(isScalarValue)
}

export function checkIdentityValue(resourceKey: string, keyOrOperation: string, value: unknown): asserts value is RecordIdentity {
  if (!isRecordIdentity(value)) throw new Error(`[loom] Resource "${resourceKey}" identity "${keyOrOperation}" is malformed.`)
}

export function identityToken(value: RecordIdentity): string {
  return JSON.stringify(stableValue(value))
}

export function snapshotIdentity<TIdentity extends RecordIdentity>(value: TIdentity): TIdentity {
  if (typeof value !== 'object') return value
  return Object.freeze({ ...value }) as TIdentity
}

function snapshotValue(value: unknown, seen = new Map<object, unknown>()): unknown {
  if (value instanceof Date) return new Date(value.getTime())
  if (Array.isArray(value)) {
    const existing = seen.get(value)
    if (existing) return existing
    const copy: unknown[] = []
    seen.set(value, copy)
    for (const item of value) copy.push(snapshotValue(item, seen))
    return Object.freeze(copy)
  }
  if (isRecord(value)) {
    const existing = seen.get(value)
    if (existing) return existing
    const copy: Record<string, unknown> = Object.create(Object.getPrototypeOf(value) === null ? null : Object.prototype)
    seen.set(value, copy)
    for (const [key, item] of Object.entries(value)) {
      Object.defineProperty(copy, key, {
        value: snapshotValue(item, seen),
        enumerable: true,
        writable: false,
        configurable: false,
      })
    }
    return Object.freeze(copy)
  }
  return value
}

export function snapshotRecord<TRecord extends object>(record: TRecord): TRecord {
  const snapshot = snapshotValue(record)
  if (!isRecord(snapshot)) throw new Error('[loom][RESOURCE_IDENTITY_INVALID] Record context must be an object.')
  return snapshot as TRecord
}

export function resolveIdentity<TIdentityFunction extends ResourceIdentityFunction>(
  resourceKey: string,
  identity: TIdentityFunction,
  record: IdentityRecord<TIdentityFunction>,
  operation: string,
): ResourceIdentityValue<TIdentityFunction> {
  const value = (identity as unknown as (value: IdentityRecord<TIdentityFunction>) => ResourceIdentityValue<TIdentityFunction>)(record)
  checkIdentityValue(resourceKey, operation, value)
  return value
}

export function snapshotBinding<TIdentityFunction extends ResourceIdentityFunction>(
  resourceKey: string,
  identity: TIdentityFunction,
  binding: { id: ResourceIdentityValue<TIdentityFunction>; record?: IdentityRecord<TIdentityFunction> },
  operation: string,
): { id: ResourceIdentityValue<TIdentityFunction>; record?: IdentityRecord<TIdentityFunction> } {
  checkIdentityValue(resourceKey, operation, binding.id)
  const id = snapshotIdentity(binding.id)
  if (binding.record !== undefined) {
    const record = snapshotRecord(binding.record)
    const rowId = resolveIdentity(resourceKey, identity, record, operation)
    if (identityToken(rowId) !== identityToken(id)) {
      throw new Error(`[loom][RESOURCE_IDENTITY_INVALID] Resource "${resourceKey}" operation "${operation}" record identity conflicts with its bound id.`)
    }
    return Object.freeze({ id, record })
  }
  return Object.freeze({ id })
}

export function snapshotRecordBinding<TIdentityFunction extends ResourceIdentityFunction>(
  resourceKey: string,
  identity: TIdentityFunction,
  record: IdentityRecord<TIdentityFunction>,
  operation: string,
): { id: ResourceIdentityValue<TIdentityFunction>; record: IdentityRecord<TIdentityFunction> } {
  const snapshot = snapshotRecord(record)
  const id = snapshotIdentity(resolveIdentity(resourceKey, identity, snapshot, operation))
  return Object.freeze({ id, record: snapshot })
}

export function sameIdentity(left: unknown, right: RecordIdentity): boolean {
  return isRecordIdentity(left) && identityToken(left) === identityToken(right)
}

export function bindRecordContext<TIdentity extends RecordIdentity, TContext extends { id?: unknown }>(
  resourceKey: string,
  operation: string,
  id: TIdentity,
  context: TContext,
): Omit<TContext, 'id'> & { id: TIdentity } {
  if (context.id !== undefined && !sameIdentity(context.id, id)) {
    throw new Error(`[loom][RESOURCE_IDENTITY_INVALID] Resource "${resourceKey}" operation "${operation}" loader identity conflicts with its binding.`)
  }
  return { ...context, id }
}
