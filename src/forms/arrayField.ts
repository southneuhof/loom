import type { ComputedRef, InjectionKey } from 'vue'
import type { SchemaIssue } from '../contracts/results'

export interface FormArrayContext {
  readonly disabled: ComputedRef<boolean>
  id: (path: readonly (string | number)[]) => string
  issue: (path: readonly (string | number)[]) => string | undefined
  touch: (path: readonly (string | number)[]) => void
  setError: (path: readonly (string | number)[], message: string | undefined) => void
  update: (field: string, rows: readonly object[], previousIndices: readonly (number | null)[], changedIndex?: number) => void
}

export const formArrayContextKey: InjectionKey<FormArrayContext> = Symbol('Form array fields')

export function arrayRowIndex(part: string | number | undefined): number | undefined {
  if (typeof part === 'string' && !/^(0|[1-9]\d*)$/.test(part)) return undefined
  const index = Number(part)
  return Number.isSafeInteger(index) && index >= 0 ? index : undefined
}

export function remapArrayPath(path: SchemaIssue['path'], field: string, previousIndices: readonly (number | null)[]): SchemaIssue['path'] | undefined {
  if (path[0] !== field) return path
  const previous = arrayRowIndex(path[1])
  if (previous === undefined) return path
  const index = previousIndices.indexOf(previous)
  return index < 0 ? undefined : [field, index, ...path.slice(2)]
}
