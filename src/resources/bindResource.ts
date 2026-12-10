import { isCancelledError } from '@tanstack/vue-query'
import type { RouteLocationRaw } from 'vue-router'
import type { ResourceRuntime } from '../adapters/resourceRuntime'
import type { RecordIdentity, RecordLoadContext, ResourceOperation } from '../contracts'
import { isStandardRowOperation, resourceOperations } from '../contracts/access'
import { WriteRefreshError } from '../contracts/results'
import type { FormOutputs } from '../forms/draft'
import { invalidateResourceData, type ResourceInvalidation } from '../query/client'
import type { QueryKey } from '../query/contracts'
import { assertAllowed, customAllowed, routeRequirement, standardAllowed, type ResourceRouteRequirement } from './access'
import { bindRecordContext, checkIdentityValue, identityToken, resolveIdentity, sameIdentity } from './identity'
import type { ResourceBinding, ResourceCustomCommand, ResourceCustomHandle, ResourceDefinitionInput, ResourceRoute, ResourceStaticRoute, ResourceVisibility } from './operations'
import { composeSourceGuards } from './sourceGuard'
import { associateResourceLoader, bindResourceRead } from './sourceMetadata'

function routeTarget<TId extends RecordIdentity>(route?: ResourceRoute<TId> | ResourceStaticRoute, id?: TId): RouteLocationRaw | undefined {
  if (!route || typeof route.params === 'function' && id === undefined) return undefined
  const params = typeof route.params === 'function' ? route.params(id!) : route.params
  return { name: route.name, ...(params && { params }) } as RouteLocationRaw
}

type Request = { searchParameters: Record<string, unknown> }
function bindLoader<TContext extends Request, TResult, TRequest extends Request = TContext>(
  load: (context: TContext) => TResult,
  metadata: Parameters<typeof associateResourceLoader>[1],
  contextFor: (context: TRequest) => TContext,
  checkResult?: (result: Awaited<TResult>) => void,
) {
  const bound = new Proxy(load, {
    async apply(target, receiver, [context]: [TRequest]) {
      const request = contextFor(context)
      const searchParameters = { ...metadata.searchParameters, ...request.searchParameters }
      const result: Awaited<TResult> = await Reflect.apply(target, receiver, [{ ...request, searchParameters }])
      checkResult?.(result)
      return result
    },
  })
  return associateResourceLoader(bound, metadata) as unknown as (context: TRequest) => Promise<Awaited<TResult>>
}

function isRecord(value: unknown): value is object {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function prepareResource<TRecord extends object, TId extends RecordIdentity>(definition: ResourceDefinitionInput<TRecord, TId>) {
  const { key: resource, identity, list, create, detail, update, delete: remove, exports } = definition
  const permissions: Record<string, string | null> = Object.create(null)
  const routeAccess: ResourceRouteRequirement[] = []
  const reads: Record<string, unknown> = Object.create(null)
  const commands: Record<string, ResourceCustomCommand<(...args: never[]) => unknown, TId, TRecord>> = Object.create(null)

  for (const operation of resourceOperations) {
    const entry = definition[operation]
    if (!entry) continue
    permissions[operation] = entry.permission
    if (entry.route) routeAccess.push(routeRequirement(resource, operation, entry.route.name, entry.permission))
  }
  for (const [name, action] of Object.entries(definition.actions ?? {})) {
    if (typeof action === 'function') reads[name] = bindResourceRead(resource, name, action)
    else {
      commands[name] = action
      if (action.route) {
        const policy = typeof action.permission === 'function' ? action.routePermission! : action.permission
        routeAccess.push(routeRequirement(resource, name, action.route.name, policy))
      }
    }
  }
  return { key: resource, routeAccess, actions: reads, bind }

  function bind(runtime: ResourceRuntime) {
    const { adapters: { access }, queryClient } = runtime
    const recordId = (record: TRecord, operation: string) => resolveIdentity(resource, identity, record, operation)
    type Policy = ResourceVisibility<TRecord> & { permission: string | null }
    type Binding = ResourceBinding<TId, TRecord> & { context?: object; searchParameters?: Record<string, unknown> }
    function checkBinding(operation: string, { id, record }: Binding) {
      checkIdentityValue(resource, operation, id)
      if (record !== undefined && !sameIdentity(recordId(record, operation), id)) {
        throw new Error(`[loom][RESOURCE_IDENTITY_INVALID] Resource "${resource}" operation "${operation}" record identity conflicts with its bound id.`)
      }
    }

    const allowed = (operation: string, policy: Policy, record?: TRecord) =>
      standardAllowed(access, operation, policy.permission, policy.visible, record)
    const assert = (operation: string, policy: Policy, record?: TRecord) =>
      assertAllowed(resource, access, operation, policy.permission, policy.visible, record)

    async function refreshWrite(operation: string, result: unknown, related: readonly string[] = [], target?: Omit<ResourceInvalidation, 'resource'>) {
      const refresh = async () => {
        await invalidateResourceData(queryClient, { resource, ...target }, true)
        for (const key of new Set(related)) {
          if (key !== resource) await invalidateResourceData(queryClient, { resource: key }, true)
        }
      }
      try {
        await refresh()
      } catch (error) {
        if (!isCancelledError(error)) throw new WriteRefreshError(operation, resource, result, refresh, error)
      }
    }

    function wrapSubmit(operation: 'create' | 'update', policy: Policy & { invalidates?: readonly string[] }, submit: (output: never, scope: { context: never; outputs: FormOutputs }) => unknown, context = {}, id?: TId, record?: TRecord, deferRefresh?: () => QueryKey | undefined) {
      return async (output: never, scope?: { outputs: FormOutputs }) => {
        assert(operation, policy, record)
        const result = await submit(output, { context: context as never, outputs: scope?.outputs ?? { get: () => undefined } })
        try {
          if (!isRecord(result)) throw new Error('Expected a record result.')
          const resultId = recordId(result as TRecord, operation)
          if (id !== undefined && !sameIdentity(resultId, id)) throw new Error('The result identity differs from the bound identity.')
        } catch (cause) {
          const message = `[loom][RESOURCE_RESULT_INVALID] The ${operation} write for resource "${resource}" may have completed. The successful result has no valid ${id === undefined ? 'resource identity' : 'identity for the bound record'}.`
          const failure: unknown = await invalidateResourceData(queryClient, { resource, id }, true)
            .catch(error => isCancelledError(error) ? undefined : error)
          throw Object.assign(new Error(failure === undefined ? message : `${message} Cache invalidation also failed.`, {
            cause: failure === undefined ? cause : new AggregateError([cause, failure]),
          }), { code: 'RESOURCE_RESULT_INVALID', operation, retryable: false, postWrite: true, writeOutcome: 'uncertain' })
        }
        await refreshWrite(operation, result, policy.invalidates, { id, deferRefresh: deferRefresh?.() })
        return result
      }
    }

    function customHandle(name: string, action: typeof commands[string], record?: TRecord): ResourceCustomHandle<typeof action.run, TId, TRecord> {
      const can = (...args: never[]) => customAllowed(name, access, action, args, record)
      return {
        can,
        async run(...args) {
          if (!can(...args)) throw new Error(`[loom] Resource "${resource}" action "${name}" is not allowed.`)
          const result = await action.run(...args)
          await refreshWrite(name, result, action.invalidates)
          return result
        },
        ...(action.route && { route: action.route }),
        withContext({ record }) {
          recordId(record, name)
          return customHandle(name, action, record)
        },
      }
    }

    function can(operation: ResourceOperation, record?: TRecord) {
      const policy = definition[operation]
      const row = isStandardRowOperation(operation) ? record : undefined
      if (policy && row !== undefined) recordId(row, operation)
      return !!policy && allowed(operation, policy, row)
    }

    function rowRoute(operation: 'detail' | 'update', override: NonNullable<typeof list>['detailRoute']) {
      const policy = definition[operation]
      if (override === false || !override && !policy?.route) return override
      return (record: TRecord) => {
        const id = recordId(record, operation)
        if (!policy || allowed(operation, policy, record)) return override ? override(record) : routeTarget(policy?.route, id)
      }
    }

    async function deleteRecord(policy: NonNullable<typeof remove>, record: TRecord, id: TId) {
      checkBinding('delete', { id, record })
      assert('delete', policy, record)
      const result = await policy.run(record)
      await refreshWrite('delete', result, policy.invalidates, { id, outcome: 'removed' })
      return result
    }

    const rowActions = { can, ...(remove && { deleteRecord: (record: TRecord) => deleteRecord(remove, record, recordId(record, 'delete')), recordIdentity: identity }) }
    const backTo = routeTarget(list?.route)
    const completion = {
      destinations(result: object, values: Readonly<Record<string, unknown>>, original?: object) {
        const record = { ...original, ...values, ...result } as TRecord
        return [
          detail?.route && allowed('detail', detail, record) && routeTarget(detail.route, recordId(record, 'navigation')),
          list?.route && allowed('list', list) && backTo,
        ].filter((target): target is RouteLocationRaw => Boolean(target))
      },
    }

    function canExport(operation: 'list' | 'detail', policy: Policy, config: boolean | { permission?: string | null }, record?: TRecord) {
      const permission = typeof config === 'object' ? config.permission : undefined
      return allowed(operation, policy, record) && (permission === undefined || standardAllowed(access, operation, permission, undefined, record))
    }
    return {
      key: resource, routeAccess, permissions,
      actions: { ...reads, ...Object.fromEntries(Object.entries(commands).map(([name, action]) => [name, customHandle(name, action)])) },
      invalidate: (args?: { id?: TId }) => invalidateResourceData(queryClient, { resource, id: args?.id }),
      ...(list && { list(options: { context?: object; query?: object; searchParameters?: Record<string, unknown> } = {}) {
        const { table, permission, route, visible, ...props } = list
        const { searchParameters: parameters, ...overrides } = options
        const searchParameters = { ...table.searchParameters, ...parameters }
        const config = exports?.list ?? props.export ?? true
        const beforeLoad = () => assert('list', list)
        return {
          ...props, ...rowActions, export: config, exportAccess: () => canExport('list', list, config),
          createRoute: props.createRoute ?? routeTarget(create?.route),
          detailRoute: rowRoute('detail', props.detailRoute), updateRoute: rowRoute('update', props.updateRoute),
          table: {
            ...table, ...overrides, searchParameters, resource, namespace: table.namespace ?? resource,
            sourceGuard: table.sourceGuard && composeSourceGuards({ beforeLoad, record() {} }, table.sourceGuard),
            load: bindLoader(table.load, { resource, operation: 'list', searchParameters, recordIdentity: identity }, context => {
              beforeLoad()
              return context
            }),
          },
        }
      } }),
      ...(create && { create(options: { context?: object; initialData?: object; load?: typeof create.form.load; searchParameters?: Record<string, unknown> } = {}) {
        const { form, permission, route, visible, invalidates, ...props } = create
        const { load: loader = form.load, searchParameters: parameters, ...overrides } = options
        const searchParameters = { ...form.searchParameters, ...parameters }
        return {
          backTo, ...props, completion,
          form: {
            ...form, ...overrides, searchParameters, resource, namespace: form.namespace ?? `${resource}.create`,
            submit: wrapSubmit('create', create, form.submit, options.context ?? form.context),
            load: loader && bindLoader(loader, { resource, operation: 'create', searchParameters }, context => {
              assert('create', create)
              return context
            }),
          },
        }
      } }),
      ...(detail && { detail(binding: Binding) {
        const { permission, route, visible, detail: factory, ...props } = detail
        const { id, record, context, searchParameters: parameters } = binding
        checkBinding('detail', binding)
        const primitive = factory({ id, record })
        const searchParameters = { ...primitive.searchParameters, ...parameters }
        const config = exports?.detail ?? false
        function beforeLoad(request: RecordLoadContext) {
          assert('detail', detail!, record)
          return bindRecordContext(resource, 'detail', id, request)
        }
        const guard = { beforeLoad, record(loaded: TRecord) {
          if (!sameIdentity(recordId(loaded, 'detail'), id)) throw new Error('[loom] Export loader returned a different record identity.')
          assert('detail', detail!, loaded)
        } }
        return {
          backTo, ...props, ...rowActions, updateRoute: rowRoute('update', props.updateRoute),
          export: typeof config === 'boolean' ? config : { ...config, detail: config.detail?.({ id, record }) },
          exportAccess: (loaded = record) => canExport('detail', detail, config, loaded),
          detail: {
            ...primitive, ...(context !== undefined && { context }), id, recordIdentity: identity, resource, searchParameters,
            namespace: primitive.namespace ?? `${resource}.detail.${identityToken(id)}`,
            sourceGuard: primitive.sourceGuard && composeSourceGuards(guard, primitive.sourceGuard),
            load: bindLoader(primitive.load, { resource, operation: 'detail', id, searchParameters }, beforeLoad),
          },
        }
      } }),
      ...(update && { update(binding: Binding & { initialData?: object }) {
        const { permission, route, visible, invalidates, load: loader, form, toDraft, ...props } = update
        const { id, record, context, initialData, searchParameters = {} } = binding
        checkBinding('update', binding)
        const namespace = `${resource}.update.${identityToken(id)}`
        function checkOriginal(loaded: unknown): asserts loaded is TRecord {
          if (!isRecord(loaded) || !sameIdentity(recordId(loaded as TRecord, 'update'), id)) {
            throw new Error('[loom][RESOURCE_IDENTITY_INVALID] Loaded edit record conflicts with its bound id.')
          }
          assert('update', update!, loaded as TRecord)
        }
        const load = bindLoader(loader, { resource, operation: 'update', id, searchParameters }, (request: RecordLoadContext) => {
          assert('update', record ? update : { permission }, record)
          return bindRecordContext(resource, 'update', id, request)
        }, loaded => { if (loaded !== undefined) checkOriginal(loaded) })
        return {
          backTo, ...props, completion,
          form: { load, id, resource, namespace, searchParameters, resolve(original: object, deferRefresh?: () => QueryKey | undefined) {
            checkOriginal(original)
            const primitive = form({ id, record: original, context: (context ?? {}) as never })
            return {
              ...primitive, ...(context !== undefined && { context }), id, resource, namespace: primitive.namespace ?? namespace,
              initialData: { ...(toDraft ? toDraft(original) : original), ...primitive.initialData, ...initialData },
              submit: wrapSubmit('update', update, primitive.submit, context ?? primitive.context, id, original, deferRefresh),
            }
          } },
        }
      } }),
      ...(remove && { delete({ id, record }: ResourceBinding<TId, TRecord> & { record: TRecord }) {
        checkBinding('delete', { id, record })
        return { can: () => allowed('delete', remove, record), route: remove.route, run: () => deleteRecord(remove, record, id) }
      } }),
    }
  }
}
