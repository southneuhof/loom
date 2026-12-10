import { inject, type InjectionKey } from 'vue'
import type { AccessAdapter } from '../contracts/access'
import type { QueryLocationAdapter, QueryValues } from '../query/contracts'
import { WriteRefreshError, type CollectionResult, type RecordResult, type SchemaIssue, type SubmitError } from '../contracts/results'
import type { AssetAdapter } from '../assets/contracts'

export interface DataAdapter {
  normalizeCollection: <TRecord extends object>(payload: unknown) => CollectionResult<TRecord>
  normalizeRecord: <TRecord extends object>(payload: unknown) => RecordResult<TRecord>
  normalizeError: (error: unknown) => SubmitError
}
export type UiAdapter = { colorPreference(): { value: 'light' | 'dark' } }
export type QueryRuntimeDefaults = { staleTime?: number; retry?: number; refetchOnWindowFocus?: boolean }
export interface FrameworkAdaptersInput {
  data?: Partial<DataAdapter>
  query?: QueryLocationAdapter
  access?: AccessAdapter
  queryDefaults?: QueryRuntimeDefaults
  ui?: UiAdapter
  assets?: AssetAdapter
}
export type ResolvedFrameworkAdapters = Required<Pick<FrameworkAdaptersInput, 'query' | 'access' | 'ui'>> & { data: DataAdapter; assets?: AssetAdapter }

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const number = (value: unknown) => typeof value === 'number' ? value : undefined
function isIssue(value: unknown): value is SchemaIssue {
  return isRecord(value) && typeof value.message === 'string' && Array.isArray(value.path)
    && value.path.every(part => typeof part === 'string' || typeof part === 'number')
    && (value.kind === undefined || value.kind === 'operational')
}

export const normalizeWriteError = (error: unknown, normalize: DataAdapter['normalizeError']): SubmitError =>
  error instanceof WriteRefreshError ? error : normalize(error)

export const defaultDataAdapter: DataAdapter = {
  normalizeCollection<TRecord extends object>(payload: unknown) {
    if (Array.isArray(payload)) return { data: payload as TRecord[] }
    if (!isRecord(payload) || !Array.isArray(payload.data)) return { data: [] }
    const source = { ...payload, ...(isRecord(payload.meta) && payload.meta) }
    const total = number(source.total)
    const pageSize = number(source.limit) ?? number(source.pageSize)
    const meta = { total, page: number(source.page), pageSize, totalPage: number(source.totalPage) ?? (total != null && pageSize ? Math.ceil(total / pageSize) : undefined) }
    return { data: payload.data as TRecord[], ...(Object.values(meta).some(value => value !== undefined) && { meta }) }
  },
  normalizeRecord: <TRecord extends object>(payload: unknown) =>
    isRecord(payload) ? (isRecord(payload.data) ? payload.data : payload) as TRecord : undefined,
  normalizeError(error) {
    if (error instanceof WriteRefreshError) return error
    if (!isRecord(error) || typeof error.message !== 'string') return { message: 'Request failed.' }
    const { message, code, operation, retryable, postWrite, writeOutcome } = error
    const issues = Array.isArray(error.issues) ? error.issues.filter(isIssue) : []
    return {
      message,
      ...(typeof code === 'string' && { code }),
      ...(typeof operation === 'string' && { operation }),
      ...(typeof retryable === 'boolean' && { retryable }),
      ...(typeof postWrite === 'boolean' && { postWrite }),
      ...(writeOutcome === 'uncertain' && { writeOutcome }),
      ...(issues.length > 0 && { issues }),
    }
  },
}
export function createMemoryQueryLocationAdapter(): QueryLocationAdapter {
  const values = new Map<string, QueryValues>()
  const listeners = new Map<string, Set<(values: QueryValues) => void>>()
  return {
    read: namespace => ({ ...values.get(namespace) }),
    write(namespace, next) {
      values.set(namespace, { ...next })
      listeners.get(namespace)?.forEach(listener => listener({ ...next }))
    },
    watch(namespace, listener) {
      const group = listeners.get(namespace) ?? new Set()
      listeners.set(namespace, group.add(listener))
      return () => group.delete(listener)
    },
  }
}

export const defaultAccessAdapter: AccessAdapter = { allows: () => true }
const defaultUiAdapter: UiAdapter = { colorPreference: () => ({ value: 'light' }) }
export function resolveFrameworkAdapters({ data, query = createMemoryQueryLocationAdapter(), access = defaultAccessAdapter, ui = defaultUiAdapter, assets }: FrameworkAdaptersInput = {}): ResolvedFrameworkAdapters {
  return { data: { ...defaultDataAdapter, ...data }, query, access, ui, ...(assets && { assets }) }
}

export const frameworkAdaptersKey: InjectionKey<ResolvedFrameworkAdapters> = Symbol.for('loom-adapters')
export function useFrameworkAdapters(): ResolvedFrameworkAdapters {
  const adapters = inject(frameworkAdaptersKey)
  if (!adapters) throw new Error('[loom] FrameworkPlugin is not installed.')
  return adapters
}
export const useFrameworkUi = (): UiAdapter => inject(frameworkAdaptersKey)?.ui ?? defaultUiAdapter
