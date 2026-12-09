/**
 * UI access contracts. Backend authorization stays authoritative; these only
 * decide whether a resource action is presented.
 *
 * A resource action renders when the resource operation exists, a matching
 * route exists, the user is allowed, and the resource policy allows it.
 * Denied actions disappear.
 */

const rowOperations = ['detail', 'update', 'delete'] as const
export const resourceOperations = ['list', 'create', ...rowOperations] as const
export type ResourceOperation = typeof resourceOperations[number]
export type StandardRowOperation = typeof rowOperations[number]

export function isStandardRowOperation(operation: string): operation is StandardRowOperation {
  return rowOperations.some((candidate) => candidate === operation)
}

/** Custom action names travel with their resource key; server auth stays final. */
export type ResourceCustomOperation = string & {}

/** Any resource operation the adapter can check: standard or custom action. */
export type ResourceAccessOperation = ResourceOperation | ResourceCustomOperation

export interface AccessRequest<TRecord = object> {
  operation: ResourceAccessOperation
  /** Permission identity owned by the resource, e.g. `roles.update`. */
  permission?: string | null
  record?: TRecord
}

export interface AccessAdapter {
  allows: (request: AccessRequest) => boolean
}
