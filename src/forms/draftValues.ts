import type { FormDraftSnapshot } from '../contracts/forms'

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

export function cloneEditable(value: unknown): unknown {
  if (value instanceof Date) return new Date(value.getTime())
  if (Array.isArray(value)) return value.map(cloneEditable)
  if (!isPlainRecord(value)) return value
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, cloneEditable(entry)]))
}

function freezeEditable(value: unknown): unknown {
  if (Array.isArray(value)) return Object.freeze(value.map(freezeEditable))
  if (!isPlainRecord(value)) return value
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, freezeEditable(entry)])))
}

export function snapshotEditable(value: unknown): unknown {
  return freezeEditable(cloneEditable(value))
}

export function equalValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  if (left instanceof Date && right instanceof Date) return left.getTime() === right.getTime()
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, index) => equalValue(value, right[index]))
  }
  if (!isPlainRecord(left) || !isPlainRecord(right)) return false
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length && keys.every((key) => Object.hasOwn(right, key) && equalValue(left[key], right[key]))
}

export function mergeInputValues(inputKeys: readonly string[], sources: readonly (object | undefined)[]): Record<string, unknown> {
  const inputKeySet = new Set(inputKeys)
  const result: Record<string, unknown> = {}
  for (const source of sources) {
    if (!source) continue
    for (const [key, value] of Object.entries(source)) {
      if (inputKeySet.has(key)) result[key] = cloneEditable(value)
    }
  }
  return result
}

export function cloneRecord(value: object): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value)) result[key] = cloneEditable(entry)
  return result
}

export function snapshotDraft<TInput extends object>(value: object): FormDraftSnapshot<TInput> {
  return snapshotEditable(value) as FormDraftSnapshot<TInput>
}
