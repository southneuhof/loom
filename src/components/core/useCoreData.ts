import { getCurrentInstance } from 'vue'
import type { RecordIdentity } from '../../contracts/load'
import type { QueryKey, QueryNamespace, QueryValues } from '../../query/contracts'
import { recordKey, stableValue, type RecordKeyInput } from '../../query/keys'
import { resourceLoaderParameters, resourceLoaderIdentity } from '../../resources/sourceMetadata'

export function instanceIdentity(fallback: string): string {
  const instance = getCurrentInstance()
  return instance ? `${fallback}-${instance.uid}` : fallback
}

export function recordCacheKey(resource: string, id: RecordIdentity | undefined, variant: RecordKeyInput['variant'], namespace: QueryNamespace | undefined, searchParameters: QueryValues, load?: unknown): QueryKey {
  const identity = resourceLoaderIdentity(load)
  if (identity?.id !== undefined && id !== undefined && JSON.stringify(stableValue(identity.id)) !== JSON.stringify(stableValue(id))) {
    throw new Error('[loom][RESOURCE_LOADER_IDENTITY_CONFLICT] Bound loader has a different record identity.')
  }
  return recordKey({ resource, id: id ?? identity?.id ?? null, variant, namespace, searchParameters: resourceLoaderParameters(load, searchParameters) })
}
