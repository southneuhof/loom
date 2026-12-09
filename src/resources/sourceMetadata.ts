import { normalizeQueryFilters } from '../query/keys'
import type { RecordIdentity } from '../contracts/load'

interface SourceMetadata {
  readonly resource: string
  readonly operation: string
  readonly id?: RecordIdentity
  readonly recordIdentity?: (record: never) => RecordIdentity
  readonly searchParameters: Readonly<Record<string, unknown>>
}

const loaderMetadata = new WeakMap<object, SourceMetadata>()

export function associateResourceLoader<TLoader extends (...args: never[]) => unknown>(loader: TLoader, metadata: SourceMetadata): TLoader {
  loaderMetadata.set(loader, metadata)
  return loader
}

export function resourceLoaderIdentity(source: unknown): SourceMetadata | undefined {
  return typeof source === 'function' ? loaderMetadata.get(source) : undefined
}

export function resourceLoaderOwner(source: unknown, explicit: string | undefined, fallback: string): string {
  const metadata = resourceLoaderIdentity(source)
  if (metadata && explicit !== undefined && explicit !== metadata.resource) {
    throw new Error(`[loom][RESOURCE_LOADER_OWNER_CONFLICT] Bound loader belongs to resource "${metadata.resource}", not "${explicit}".`)
  }
  return metadata?.resource ?? explicit ?? fallback
}

export function resourceLoaderParameters(source: unknown, explicit: Readonly<Record<string, unknown>> | undefined): Readonly<Record<string, unknown>> {
  return normalizeQueryFilters({ ...resourceLoaderIdentity(source)?.searchParameters, ...explicit })
}

export function bindResourceRead<TLoader extends (...args: never[]) => unknown>(resource: string, operation: string, load: TLoader): TLoader {
  const owner = resourceLoaderIdentity(load)
  if (owner) {
    if (owner.resource !== resource || owner.operation !== operation) {
      throw new Error(`[loom][RESOURCE_LOADER_OWNER_CONFLICT] Action belongs to "${owner.resource}.${owner.operation}", not "${resource}.${operation}".`)
    }
    return load
  }
  return associateResourceLoader(new Proxy(load, {}), { resource, operation, searchParameters: {} })
}
