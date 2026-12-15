import type { ResourceCustomCommand } from './operations'
import type { RecordIdentity } from '../contracts/load'
import type { AccessAdapter } from '../contracts/access'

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
      if (existing && (existing.resourceKey !== requirement.resourceKey || existing.operation !== requirement.operation
        || existing.permissions.length !== requirement.permissions.length
        || existing.permissions.some((permission, index) => permission !== requirement.permissions[index]))) {
        throw new Error(`[loom] Route action conflict for "${requirement.name}".`)
      }
      routes.set(requirement.name, requirement)
    }
  }
  return (name: string, access: AccessAdapter): boolean | undefined => {
    const requirement = routes.get(name)
    if (!requirement) return undefined
    const { operation, permissions } = requirement
    return permissions.length > 0 && permissions.every(permission => access.allows({ operation, permission }))
  }
}

export function customAllowed<TRun extends (...args: never[]) => unknown, TIdentity extends RecordIdentity, TRecord extends object>(
  name: string, access: AccessAdapter, action: ResourceCustomCommand<TRun, TIdentity, TRecord>, args: Parameters<TRun>, record?: TRecord,
): boolean {
  const { permission } = action
  const policy = typeof permission === 'function' ? permission(...args) : permission
  const required = policy === null || typeof policy === 'string' ? [policy] : policy
  if (!required.length || !required.every(permission => permission !== '' && access.allows({ operation: name, permission, ...(record && { record }) }))) return false
  if (record && Object.hasOwn(record, 'allowedOperations')) {
    const operations = Reflect.get(record, 'allowedOperations')
    if (!Array.isArray(operations) || !operations.every(code => typeof code === 'string' && code.length > 0) || !operations.includes(name)) return false
  }
  return action.visible?.({ record, access }) ?? true
}

export function routeRequirement(resourceKey: string, operation: string, name: string, permission: string | null | readonly string[]): ResourceRouteRequirement {
  const permissions = permission === null || typeof permission === 'string' ? [permission] : [...new Set(permission)].sort()
  return { name, resourceKey, operation, permissions }
}
