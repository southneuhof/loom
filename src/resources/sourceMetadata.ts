import { normalizeQueryFilters } from '../query/keys'
import type { RecordIdentity } from '../contracts/load'

interface SourceMetadata {
  readonly resource: string
  readonly operation: string
  readonly id?: RecordIdentity
  readonly searchParameters: Readonly<Record<string, unknown>>
}

const sourceMetadataKey = Symbol()

type ResourceSource = { readonly [sourceMetadataKey]?: SourceMetadata }

export function associateResourceLoader<TLoader extends (...args: never[]) => unknown>(loader: TLoader, metadata: SourceMetadata): TLoader {
  return Object.assign(loader, { [sourceMetadataKey]: metadata })
}

export function resourceLoaderIdentity(source: unknown): SourceMetadata | undefined {
  return typeof source === 'function' ? (source as ResourceSource)[sourceMetadataKey] : undefined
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

export function bindResourceRead<TArgs extends unknown[], TResult>(resource: string, operation: string, load: (...args: TArgs) => TResult): (...args: TArgs) => TResult {
  const owner = resourceLoaderIdentity(load)
  if (owner) {
    if (owner.resource !== resource || owner.operation !== operation) {
      throw new Error(`[loom][RESOURCE_LOADER_OWNER_CONFLICT] Action belongs to "${owner.resource}.${owner.operation}", not "${resource}.${operation}".`)
    }
    return load
  }
  return associateResourceLoader((...args: TArgs) => load(...args), { resource, operation, searchParameters: {} })
}
