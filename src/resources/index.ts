export { defineResource } from './defineResource'
export { isStandardRowOperation } from '../contracts/access'
export type {
  Resource,
  ResourceBinding,
  ResourceCreateDeclaration,
  ResourceCustomCommand,
  ResourceCustomContext,
  ResourceCustomHandle,
  ResourceCustomPermission,
  ResourceDeleteDeclaration,
  ResourceDetailDeclaration,
  ResourceIdentityFunction,
  ResourceIdentityValue,
  ResourceListDeclaration,
  ResourceRoute,
  ResourceRoutePermission,
  ResourceRouteParams,
  ResourceStaticRoute,
  ResourceUpdateDeclaration,
  ResourceVisibility,
} from './operations'
export { createResourceRouteAccess } from './access'
export type { ResourceRouteRequirement } from './access'
export { createResourceRuntime, useResourceRuntime } from '../adapters/resourceRuntime'
export type { ResourceRuntime } from '../adapters/resourceRuntime'
export { composeSourceGuards } from './sourceGuard'
export type { SourceGuard } from './sourceGuard'

export { useResource } from './useResource'
export type { Source } from './source'
