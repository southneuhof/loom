import { normalizeQueryFilters } from '../query/keys'
import type { RecordIdentity } from '../contracts/load'

type SourceMetadata = Readonly<{ resource: string; operation: string; id?: RecordIdentity; recordIdentity?: (record: never) => RecordIdentity; searchParameters: Readonly<Record<string, unknown>> }>
const metadata = new WeakMap<object, SourceMetadata>()

export function associateResourceLoader<T extends (...args: never[]) => unknown>(loader: T, source: SourceMetadata): T {
  metadata.set(loader, source)
  return loader
}
export const resourceLoaderIdentity = (source: unknown) => typeof source === 'function' ? metadata.get(source) : undefined
export const resourceLoaderParameters = (source: unknown, explicit: Readonly<Record<string, unknown>> | undefined) =>
  normalizeQueryFilters({ ...resourceLoaderIdentity(source)?.searchParameters, ...explicit })

export function resourceLoaderOwner(source: unknown, explicit: string | undefined, fallback: string): string {
  const owner = resourceLoaderIdentity(source)?.resource
  if (owner !== undefined && explicit !== undefined && owner !== explicit) throw new Error(`[loom][RESOURCE_LOADER_OWNER_CONFLICT] Bound loader belongs to resource "${owner}", not "${explicit}".`)
  return owner ?? explicit ?? fallback
}

export function bindResourceRead<T extends (...args: never[]) => unknown>(resource: string, operation: string, load: T): T {
  const owner = metadata.get(load)
  if (owner && (owner.resource !== resource || owner.operation !== operation)) throw new Error(`[loom][RESOURCE_LOADER_OWNER_CONFLICT] Action belongs to "${owner.resource}.${owner.operation}", not "${resource}.${operation}".`)
  return owner ? load : associateResourceLoader(new Proxy(load, {}), { resource, operation, searchParameters: {} })
}
