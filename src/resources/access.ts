import type { ResourceCustomCommand, ResourceCustomPermission } from './operations'
import type { RecordIdentity } from '../contracts/load'
import type { AccessAdapter, ResourceOperation } from '../contracts/access'

export interface ResourceRouteRequirement {
  readonly name: string
  readonly resourceKey: string
  readonly operation: string
  readonly permissions: readonly (string | null)[]
}

export function createResourceRouteAccess(resources: readonly { readonly routeAccess: readonly ResourceRouteRequirement[] }[]) {
  const routes = new Map<string, ResourceRouteRequirement>()
  for (const { routeAccess } of resources) {
    for (const requirement of routeAccess) {
      const existing = routes.get(requirement.name)
      if (existing && (
        existing.resourceKey !== requirement.resourceKey ||
        existing.operation !== requirement.operation ||
        existing.permissions.length !== requirement.permissions.length ||
        existing.permissions.some((permission, index) => permission !== requirement.permissions[index])
      )) {
        throw new Error(`[loom] Route action conflict for "${requirement.name}".`)
      }
      routes.set(requirement.name, requirement)
    }
  }
  return (name: string, access: AccessAdapter): boolean | undefined => {
    const requirement = routes.get(name)
    if (!requirement) return undefined
    const decisions = requirement.permissions.map((permission) => access.allows({ operation: requirement.operation, permission }))
    return decisions.every(Boolean)
  }
}

function permissionRequest(
  access: AccessAdapter,
  operation: ResourceOperation | string,
  permission: string | null,
  record?: object,
): boolean {
  return access.allows({
    operation,
    permission,
    ...(record ? { record } : {}),
  })
}

export function standardAllowed<TRecord extends object>(
  access: AccessAdapter,
  operation: ResourceOperation,
  permission: string | null,
  visible: ((context: { record?: TRecord; access: AccessAdapter }) => boolean) | undefined,
  record?: TRecord,
): boolean {
  return permissionRequest(access, operation, permission, record)
    && (!visible || visible({ record, access }))
}

export function assertAllowed<TRecord extends object>(
  resourceKey: string,
  access: AccessAdapter,
  operation: ResourceOperation,
  permission: string | null,
  visible: ((context: { record?: TRecord; access: AccessAdapter }) => boolean) | undefined,
  record?: TRecord,
): void {
  if (!standardAllowed(access, operation, permission, visible, record)) {
    throw new Error(`[loom] Resource "${resourceKey}" action "${operation}" is not allowed.`)
  }
}

function customPermission<TRun extends (...args: never[]) => unknown>(
  resourceKey: string,
  actionName: string,
  permission: ResourceCustomPermission<TRun>,
  args: Parameters<TRun>,
): string[] | null {
  const resolved = typeof permission === 'function' ? permission(...args) : permission
  if (!isPermission(resolved)) {
    throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${resourceKey}" action "${actionName}" permission must resolve to a nonempty string, a nonempty string array, or null.`)
  }
  return resolved === null ? null : typeof resolved === 'string' ? [resolved] : [...resolved]
}

function customRowAllows(actionName: string, record: object | undefined): boolean {
  if (!record || !Object.hasOwn(record, 'allowedOperations')) return true
  const operations = Reflect.get(record, 'allowedOperations')
  return Array.isArray(operations)
    && operations.every((name) => typeof name === 'string' && name.length > 0)
    && operations.includes(actionName)
}

export function customAllowed<TRun extends (...args: never[]) => unknown, TIdentity extends RecordIdentity, TRecord extends object>(
  resourceKey: string,
  actionName: string,
  access: AccessAdapter,
  action: ResourceCustomCommand<TRun, TIdentity, TRecord>,
  args: Parameters<TRun>,
  record?: TRecord,
): boolean {
  const permission = customPermission(resourceKey, actionName, action.permission, args)
  const requests = permission === null ? [null] : permission
  const allowed = requests.every((required) => access.allows({
    operation: actionName,
    permission: required,
    ...(record ? { record } : {}),
  }))
  return allowed
    && customRowAllows(actionName, record)
    && (!action.visible || action.visible({ record, access }))
}

export function routeRequirement(
  resourceKey: string,
  operation: string,
  name: string,
  permission: string | null | readonly string[],
): ResourceRouteRequirement {
  const permissions = Array.isArray(permission) ? [...new Set(permission)].sort() : [permission as string | null]
  return Object.freeze({ name, resourceKey, operation, permissions: Object.freeze(permissions) })
}

export function isPermission(value: unknown): value is string | null | readonly string[] {
  return value === null || typeof value === 'string' && value.length > 0 ||
    Array.isArray(value) && value.length > 0 && value.every((code) => typeof code === 'string' && code.length > 0)
}

export function routePermissionPolicyError(resourceKey: string, actionName: string): Error {
  return new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${resourceKey}" action "${actionName}" routePermission only applies to routed commands with argument-dependent permission.`)
}
