import { composeSourceGuards, type SourceGuard } from './sourceGuard'
import type { FormOutputs } from '../forms/outputs'
import type { AccessAdapter, CollectionLoadContext, RecordIdentity, RecordLoadContext, ResourceOperation } from '../contracts'
import { type ResourceInvalidation, invalidateResourceData } from '../query/client'
import { WriteRefreshError } from '../contracts/results'
import { isStandardRowOperation, resourceOperations } from '../contracts/access'
import { isCancelledError } from '@tanstack/vue-query'
import { bindRecordContext, checkIdentityValue, identityToken, resolveIdentity, sameIdentity, snapshotBinding, snapshotIdentity, snapshotRecord, snapshotRecordBinding } from './identity'
import type { ResourceRuntime } from '../adapters/resourceRuntime'
import { associateResourceLoader, bindResourceRead } from './sourceMetadata'
import { assertAllowed, customAllowed, isPermission, routePermissionPolicyError, routeRequirement, standardAllowed, type ResourceRouteRequirement } from './access'
import type {
  IdentityRecord,
  ResourceCustomCommand,
  ResourceCustomHandle,
  ResourceDeleteDeclaration,
  ResourceDefinitionInput,
  ResourceIdentityFunction,
  ResourceIdentityValue,
  ResourceRoute,
  ResourceStaticRoute,
} from './operations'
import type { RouteLocationRaw } from 'vue-router'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assertDeclaration(resourceKey: string, value: unknown): asserts value is Record<string, unknown> {
  if (!isRecord(value)) throw new Error('[loom][RESOURCE_IDENTITY_INVALID] Resource declaration must be an object.')
  if (typeof value.key !== 'string' || value.key.length === 0) throw new Error('[loom][RESOURCE_IDENTITY_INVALID] Resource key must be a nonempty string.')
  if (typeof value.identity !== 'function') throw new Error(`[loom][RESOURCE_IDENTITY_INVALID] Resource "${resourceKey}" needs an identity function.`)
  const supported = new Set(['key', 'identity', ...resourceOperations, 'actions', 'exports'])
  for (const member of Object.keys(value)) {
    if (!supported.has(member)) throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${resourceKey}" member "${member}" is not supported.`)
  }
  if (value.exports !== undefined) {
    if (!isRecord(value.exports)) throw new Error('[loom] Resource exports must be an object.')
    for (const [operation, configuration] of Object.entries(value.exports)) {
      if (operation !== 'list' && operation !== 'detail') throw new Error(`[loom] Unknown export surface "${operation}".`)
      if (typeof configuration !== 'boolean' && !isRecord(configuration)) throw new Error(`[loom] Export "${operation}" must be a boolean or configuration object.`)
      if (isRecord(configuration) && configuration.formats !== undefined && (!Array.isArray(configuration.formats) || configuration.formats.some(format => format !== 'xlsx' && format !== 'pdf'))) throw new Error('[loom] Export formats must contain only xlsx or pdf.')
    }
  }
  if (value.actions !== undefined && !isRecord(value.actions)) throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${resourceKey}" actions must be an object.`)
}

function assertPermission(resourceKey: string, operation: string, permission: unknown): asserts permission is string | null {
  if (permission === null) return
  if (typeof permission !== 'string' || permission.length === 0) {
    throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${resourceKey}" operation "${operation}" needs a permission string or null.`)
  }
}

function assertInvalidates(resourceKey: string, operation: string, invalidates: unknown): void {
  if (invalidates === undefined) return
  if (!Array.isArray(invalidates) || invalidates.some((key) => typeof key !== 'string' || key.length === 0)) {
    throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${resourceKey}" operation "${operation}" invalidates must be an array of nonempty resource keys.`)
  }
}

function assertOperation(resourceKey: string, operation: string, entry: unknown): asserts entry is Record<string, unknown> {
  if (!isRecord(entry)) throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${resourceKey}" operation "${operation}" must be an object.`)
  assertPermission(resourceKey, operation, entry.permission)
  if (operation === 'create' || operation === 'update' || operation === 'delete') assertInvalidates(resourceKey, operation, entry.invalidates)
  if (operation === 'update' && typeof entry.load !== 'function') throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${resourceKey}" update load must be a function.`)
  if (entry.visible !== undefined && typeof entry.visible !== 'function') {
    throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${resourceKey}" operation "${operation}" visible must be a function.`)
  }
  if ((operation === 'list' && !isRecord(entry.table))
    || (operation === 'create' && !isRecord(entry.form))
    || (operation === 'detail' && typeof entry.detail !== 'function')
    || (operation === 'update' && typeof entry.form !== 'function')
    || (operation === 'delete' && typeof entry.run !== 'function')) {
    throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${resourceKey}" operation "${operation}" is missing its operation member.`)
  }
}

function withoutMembers(value: object, members: readonly string[]): Record<string, unknown> {
  const result: Record<string, unknown> = { ...value }
  for (const member of members) delete result[member]
  return result
}

function routeTarget<TIdentity extends RecordIdentity>(route: ResourceRoute<TIdentity> | ResourceStaticRoute | undefined, id?: TIdentity): RouteLocationRaw | undefined {
  if (!route) return undefined
  if (typeof route.params === 'function') {
    return id === undefined ? undefined : { name: route.name, params: route.params(id) } as RouteLocationRaw
  }
  return route.params ? { name: route.name, params: route.params } as RouteLocationRaw : { name: route.name } as RouteLocationRaw
}

function wrapUnboundLoad<TContext extends { searchParameters: Record<string, unknown> }, TResult>(
  access: AccessAdapter,
  resourceKey: string,
  operation: 'list' | 'create',
  permission: string | null,
  visible: ((context: { access: AccessAdapter }) => boolean) | undefined,
  load: (context: TContext) => TResult,
  searchParameters: Record<string, unknown> = {},
  recordIdentity?: ResourceIdentityFunction,
): (context: TContext) => Promise<Awaited<TResult>> {
  const bound = async (context: TContext): Promise<Awaited<TResult>> => {
    assertAllowed(resourceKey, access, operation, permission, visible)
    return await load({ ...context, searchParameters: { ...searchParameters, ...context.searchParameters } })
  }
  return associateResourceLoader(bound, { resource: resourceKey, operation, searchParameters, recordIdentity })
}

function wrapRecordLoad<TRecord extends object, TResult>(
  access: AccessAdapter,
  resourceKey: string,
  operation: 'detail',
  permission: string | null,
  visible: ((context: { record?: TRecord; access: AccessAdapter }) => boolean) | undefined,
  id: RecordIdentity,
  record: TRecord | undefined,
  load: (context: RecordLoadContext) => TResult,
  searchParameters: Record<string, unknown> = {},
): (context: RecordLoadContext) => Promise<Awaited<TResult>> {
  const bound = async (context: RecordLoadContext): Promise<Awaited<TResult>> => {
    assertAllowed(resourceKey, access, operation, permission, visible, record)
    const boundContext = bindRecordContext(resourceKey, operation, id, context)
    return await load({ ...boundContext, searchParameters: { ...searchParameters, ...boundContext.searchParameters } })
  }
  return associateResourceLoader(bound, { resource: resourceKey, operation, id, searchParameters })
}

function refreshResource(runtime: ResourceRuntime, resource: string, id?: RecordIdentity, outcome: ResourceInvalidation['outcome'] = 'refresh'): Promise<void> {
  return invalidateResourceData(runtime.queryClient, { resource, id, outcome }, true)
}

async function invalidateAfterWrite(
  runtime: ResourceRuntime,
  resourceKey: string,
  operation: string,
  id?: RecordIdentity,
  result?: unknown,
  extraResources: readonly string[] = [],
): Promise<void> {
  const related = [...new Set(extraResources)].filter((key) => key !== resourceKey)
  const refresh = async () => {
    await refreshResource(runtime, resourceKey, id, operation === 'delete' ? 'removed' : 'refresh')
    for (const relatedKey of related) {
      await refreshResource(runtime, relatedKey)
    }
  }
  try {
    await refresh()
  } catch (error) {
    if (isCancelledError(error)) return
    throw new WriteRefreshError(operation, resourceKey, result, refresh, error)
  }
}

async function runDelete<TIdentity extends RecordIdentity, TRecord extends object>(
  runtime: ResourceRuntime,
  resourceKey: string,
  declaration: ResourceDeleteDeclaration<TIdentity, TRecord>,
  binding: { id: TIdentity; record?: TRecord },
): Promise<unknown> {
  assertAllowed(resourceKey, runtime.adapters.access, 'delete', declaration.permission, declaration.visible, binding.record)
  if (!binding.record) throw new Error('[loom][RESOURCE_RECORD_REQUIRED] Delete requires its selected record.')
  const result = await declaration.run(binding.record)
  await invalidateAfterWrite(runtime, resourceKey, 'delete', binding.id, result, declaration.invalidates)
  return result
}

async function invalidateInvalidResult(
  runtime: ResourceRuntime,
  resourceKey: string,
  operation: string,
  id: RecordIdentity | undefined,
  cause: unknown,
): Promise<never> {
  let refreshFailure: unknown
  try {
    await refreshResource(runtime, resourceKey, id)
  } catch (error) {
    if (!isCancelledError(error)) refreshFailure = error
  }
  const detail = id === undefined
    ? 'The successful result has no valid resource identity.'
    : 'The successful result has no valid identity for the bound record.'
  const message = `[loom][RESOURCE_RESULT_INVALID] The ${operation} write for resource "${resourceKey}" may have completed. ${detail}`
  throw Object.assign(new Error(refreshFailure === undefined ? message : `${message} Cache invalidation also failed.`, {
    cause: refreshFailure === undefined ? cause : new AggregateError([cause, refreshFailure]),
  }), { code: 'RESOURCE_RESULT_INVALID', operation, retryable: false, postWrite: true, writeOutcome: 'uncertain' })
}

function wrapSubmit<TIdentityFunction extends ResourceIdentityFunction, TRecord extends object, TSubmitInput extends object, TSubmitResult>(
  runtime: ResourceRuntime,
  resourceKey: string,
  operation: 'create' | 'update',
  permission: string | null,
  visible: ((context: { record?: TRecord; access: AccessAdapter }) => boolean) | undefined,
  identity: TIdentityFunction,
  id: ResourceIdentityValue<TIdentityFunction> | undefined,
  record: TRecord | undefined,
  submit: (output: TSubmitInput, ...args: never[]) => TSubmitResult,
  context: object = {},
  invalidates: readonly string[] = [],
): (output: TSubmitInput, scope?: { outputs: FormOutputs }) => Promise<Awaited<TSubmitResult>> {
  return async (output, scope?: { outputs: FormOutputs }): Promise<Awaited<TSubmitResult>> => {
    assertAllowed(resourceKey, runtime.adapters.access, operation, permission, visible, operation === 'update' ? record : undefined)
    const invoke = submit as unknown as (output: TSubmitInput, scope: { context: object; outputs: FormOutputs }) => TSubmitResult
    const result = await invoke(output, { context, outputs: scope?.outputs ?? { get: () => undefined } })
    try {
      if (!isRecord(result)) throw new Error('Expected a record result.')
      const resultId = resolveIdentity(resourceKey, identity, result as IdentityRecord<TIdentityFunction>, operation)
      if (id !== undefined && !sameIdentity(resultId, id)) throw new Error('The result identity differs from the bound identity.')
    } catch (error) {
      await invalidateInvalidResult(runtime, resourceKey, operation, id, error)
    }
    await invalidateAfterWrite(runtime, resourceKey, operation, id, result, invalidates)
    return result
  }
}

function customHandle<
  TRun extends (...args: never[]) => unknown,
  TIdentity extends RecordIdentity,
  TRecord extends object,
  TIdentityFunction extends ResourceIdentityFunction,
>(runtime: ResourceRuntime, resourceKey: string, actionName: string, action: ResourceCustomCommand<TRun, TIdentity, TRecord>, identity: TIdentityFunction): ResourceCustomHandle<TRun, TIdentity, TRecord> {
  const route = action.route
  const createHandle = (record?: TRecord): ResourceCustomHandle<TRun, TIdentity, TRecord> => ({
    can: (...args) => {
      return customAllowed(resourceKey, actionName, runtime.adapters.access, action, args, record)
    },
    run: async (...args): Promise<Awaited<ReturnType<TRun>>> => {
      if (!customAllowed(resourceKey, actionName, runtime.adapters.access, action, args, record)) {
        throw new Error(`[loom] Resource "${resourceKey}" action "${actionName}" is not allowed.`)
      }
      const result = await action.run(...args)
      await invalidateAfterWrite(runtime, resourceKey, actionName, undefined, result, action.invalidates)
      return result as Awaited<ReturnType<TRun>>
    },
    ...(route ? { route } : {}),
    withContext: (context) => {
      if (!isRecord(context) || !isRecord(context.record)) {
        throw new Error(`[loom][RESOURCE_IDENTITY_INVALID] Resource "${resourceKey}" action "${actionName}" context needs a record object.`)
      }
      const snapshot = snapshotRecord(context.record as TRecord)
      resolveIdentity(resourceKey, identity, snapshot as unknown as IdentityRecord<TIdentityFunction>, actionName)
      return createHandle(snapshot)
    },
  })

  return createHandle()
}

type ResourceDefinition<TIdentity extends ResourceIdentityFunction> = Omit<ResourceDefinitionInput<TIdentity>, 'update'> & {
  update?: Omit<NonNullable<ResourceDefinitionInput<TIdentity>['update']>, 'form' | 'toDraft' | 'load'> & {
    load: (context: RecordLoadContext) => unknown
    form: (binding: { id: ResourceIdentityValue<TIdentity>; record: IdentityRecord<TIdentity>; context: never }) => import('./operations').UpdateFormBag
    toDraft?: (record: never) => object
  }
}

export function prepareResource<TIdentity extends ResourceIdentityFunction>(definition: ResourceDefinition<TIdentity>) {
  const { key, identity } = definition
  assertDeclaration(key, definition)
  const permissions: Record<string, string | null> = Object.create(null)
  const routeAccess: ResourceRouteRequirement[] = []
  const reads: Record<string, unknown> = Object.create(null)
  const commands: Record<string, ResourceCustomCommand<(...args: never[]) => unknown, ResourceIdentityValue<TIdentity>, IdentityRecord<TIdentity>>> = Object.create(null)
  for (const operation of resourceOperations) {
    const entry = definition[operation]
    if (entry === undefined) continue
    assertOperation(key, operation, entry)
    permissions[operation] = entry.permission
    if (entry.route) routeAccess.push(routeRequirement(key, operation, entry.route.name, entry.permission))
  }

  for (const [name, action] of Object.entries(definition.actions ?? {})) {
    if (typeof action === 'function') {
      reads[name] = bindResourceRead(key, name, action)
      continue
    }
    if (resourceOperations.some((operation) => operation === name)) {
      throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${key}" standard operation "${name}" belongs at the top level.`)
    }
    if (!isRecord(action) || typeof action.run !== 'function') {
      throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${key}" action "${name}" needs a run function.`)
    }
    for (const member of Object.keys(action)) {
      if (!['run', 'permission', 'visible', 'route', 'routePermission', 'invalidates'].includes(member)) {
        throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${key}" action "${name}" member "${member}" is not supported.`)
      }
    }
    assertInvalidates(key, name, action.invalidates)
    if (action.visible !== undefined && typeof action.visible !== 'function') {
      throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${key}" action "${name}" visible must be a function.`)
    }
    const { permission, route, routePermission } = action
    const dynamic = typeof permission === 'function'
    const hasRoutePermission = Object.hasOwn(action, 'routePermission')
    if (!dynamic && !isPermission(permission)) {
      throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${key}" action "${name}" needs a permission policy.`)
    }
    if (hasRoutePermission && (!dynamic || !route)) throw routePermissionPolicyError(key, name)
    if (route) {
      if (dynamic && !hasRoutePermission) {
        throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${key}" action "${name}" has argument-dependent permission and needs routePermission for route entry.`)
      }
      const policy = dynamic ? routePermission : permission
      if (!isPermission(policy)) {
        throw new Error(`[loom][SURFACE_OPTION_INVALID] Resource "${key}" action "${name}" routePermission must be a nonempty permission string, a nonempty string array, or null.`)
      }
      routeAccess.push(routeRequirement(key, name, route.name, policy))
    }
    commands[name] = action
  }

  const routes = Object.freeze(routeAccess)
  return {
    key,
    routeAccess: routes,
    actions: Object.freeze(reads),
    bind(runtime: ResourceRuntime) {
      const actions = Object.fromEntries(Object.entries(commands).map(([name, action]) =>
        [name, customHandle(runtime, key, name, action, identity)]))
      return { key, routeAccess: routes, permissions, actions: { ...reads, ...actions }, ...bindOperations<TIdentity>(runtime, definition) }
    },
  }
}

function bindOperations<TIdentityFunction extends ResourceIdentityFunction>(
  runtime: ResourceRuntime,
  definition: ResourceDefinition<TIdentityFunction>,
) {
  const { key: resourceKey, identity } = definition
  const access = runtime.adapters.access
  const page: Record<string, unknown> = {
    invalidate: async (args?: { id?: ResourceIdentityValue<TIdentityFunction> }) => {
      if (args?.id !== undefined) checkIdentityValue(resourceKey, 'invalidate', args.id)
      await invalidateResourceData(runtime.queryClient, { resource: resourceKey, id: args?.id === undefined ? undefined : snapshotIdentity(args.id) })
    },
  }

  type RecordForRoute = IdentityRecord<TIdentityFunction>
  type RowRoute = NonNullable<ResourceDefinitionInput<TIdentityFunction>['list']>['detailRoute']
  function bindRowRoute(
    operation: 'detail' | 'update',
    route: RowRoute,
    declaration: {
      route?: ResourceRoute<ResourceIdentityValue<TIdentityFunction>>
      permission: string | null
      visible?: (context: { record?: RecordForRoute; access: AccessAdapter }) => boolean
    } | undefined,
  ): Exclude<RowRoute, false> {
    if (typeof route !== 'function' && (route !== undefined || !declaration?.route)) return undefined
    return (record) => {
      const id = resolveIdentity(resourceKey, identity, record, operation)
      if (declaration && !standardAllowed(access, operation, declaration.permission, declaration.visible, record)) return undefined
      return typeof route === 'function' ? route(record) : routeTarget(declaration?.route, id)
    }
  }

  function canOperation(operation: ResourceOperation, record?: IdentityRecord<TIdentityFunction>): boolean {
    const current = definition[operation]
    if (!current) return false
    const visible = 'visible' in current ? current.visible : undefined
    const row = isStandardRowOperation(operation) ? record : undefined
    if (row !== undefined) resolveIdentity(resourceKey, identity, row, operation)
    return standardAllowed(access, operation, current.permission, visible, row)
  }

  function bindDeleteAction() {
    const deleteDeclaration = definition.delete
    if (!deleteDeclaration) return undefined
    return {
      deleteRecord: async (record: IdentityRecord<TIdentityFunction>) => {
        const binding = snapshotRecordBinding(resourceKey, identity, record, 'delete')
        return runDelete(runtime, resourceKey, deleteDeclaration, binding)
      },
      recordIdentity: identity,
    }
  }

  if (definition.list) {
    const declaration = definition.list
    page.list = (options: { context?: object; query?: object; searchParameters?: Record<string, unknown> } = {}) => {
      const table = declaration.table
      const searchParameters = { ...(table.searchParameters ?? {}), ...(options.searchParameters ?? {}) }
      const accessGuard: SourceGuard<IdentityRecord<TIdentityFunction>, CollectionLoadContext<object>> = {
        beforeLoad() { assertAllowed(resourceKey, access, 'list', declaration.permission, declaration.visible) },
        record() {},
      }
      const tableBag = {
        ...table,
        ...(options.context !== undefined ? { context: options.context } : {}),
        ...(options.query !== undefined ? { query: options.query } : {}),
        searchParameters,
        resource: resourceKey,
        namespace: table.namespace ?? resourceKey,
        sourceGuard: table.sourceGuard ? composeSourceGuards(accessGuard, table.sourceGuard) : undefined,
        load: wrapUnboundLoad(access, resourceKey, 'list', declaration.permission, declaration.visible, table.load, searchParameters, identity),
      }
      const list = withoutMembers(declaration, ['permission', 'route', 'visible', 'table', 'can', 'deleteRecord', 'recordIdentity'])
      list.table = tableBag
      const exportConfig = (definition.exports?.list as unknown) ?? declaration.export ?? true
      const exportPermission = isRecord(exportConfig) && 'permission' in exportConfig ? (exportConfig.permission as string | null | undefined) : undefined
      list.export = exportConfig
      list.exportAccess = () =>
        standardAllowed(access, 'list', declaration.permission, declaration.visible)
        && (exportPermission === undefined || standardAllowed(access, 'list', exportPermission, undefined))
      if (declaration.createRoute === undefined && definition.create?.route) list.createRoute = routeTarget(definition.create.route)
      const detailRoute = bindRowRoute('detail', declaration.detailRoute, definition.detail)
      if (detailRoute !== undefined) list.detailRoute = detailRoute
      const updateRoute = bindRowRoute('update', declaration.updateRoute, definition.update)
      if (updateRoute !== undefined) list.updateRoute = updateRoute
      list.can = canOperation
      const deleteAction = bindDeleteAction()
      if (deleteAction) Object.assign(list, deleteAction)
      return list
    }
  }

  const completion = {
    destinations: (result: object, values: Readonly<Record<string, unknown>>, original?: object) => {
      const current = { ...original, ...values, ...result } as IdentityRecord<TIdentityFunction>
      const destinations: RouteLocationRaw[] = []
      const detail = definition.detail
      if (detail?.route && standardAllowed(runtime.adapters.access, 'detail', detail.permission, detail.visible, current)) {
        const target = routeTarget(detail.route, resolveIdentity(resourceKey, identity, current, 'navigation'))
        if (target) destinations.push(target)
      }
      const list = definition.list
      if (list?.route && standardAllowed(runtime.adapters.access, 'list', list.permission, list.visible)) {
        const target = routeTarget(list.route)
        if (target) destinations.push(target)
      }
      return destinations
    },
  }

  function formViewProps(declaration: { defaultTo?: unknown }, exclude: readonly string[] = []): Record<string, unknown> {
    return {
      completion,
      ...(definition.list?.route ? { backTo: routeTarget(definition.list.route) } : {}),
      ...withoutMembers(declaration, ['permission', 'route', 'visible', 'invalidates', 'form', ...exclude]),
      ...(declaration.defaultTo !== undefined ? { defaultTo: declaration.defaultTo } : {}),
    }
  }

  if (definition.create) {
    const declaration = definition.create
    page.create = (options: { context?: object; initialData?: object; load?: (context: RecordLoadContext) => unknown; searchParameters?: Record<string, unknown> } = {}) => {
      const form = declaration.form
      const submit = form.submit
      const searchParameters = { ...(form.searchParameters ?? {}), ...(options.searchParameters ?? {}) }
      const load = options.load ?? form.load
      return {
        ...formViewProps(declaration),
        form: {
          ...form,
          ...(options.context !== undefined ? { context: options.context } : {}),
          ...(options.initialData !== undefined ? { initialData: options.initialData } : {}),
          searchParameters,
          resource: resourceKey,
          namespace: form.namespace ?? `${resourceKey}.create`,
          submit: wrapSubmit(runtime, resourceKey, 'create', declaration.permission, declaration.visible, identity, undefined, undefined, submit, options.context ?? form.context, declaration.invalidates),
          ...(load ? { load: wrapUnboundLoad(access, resourceKey, 'create', declaration.permission, declaration.visible, load, searchParameters) } : {}),
        },
      }
    }
  }

  if (definition.detail) {
    const declaration = definition.detail
    page.detail = (binding: { id: ResourceIdentityValue<TIdentityFunction>; record?: IdentityRecord<TIdentityFunction>; context?: object; searchParameters?: Record<string, unknown> }) => {
      const bound = snapshotBinding(resourceKey, identity, binding, 'detail')
      const primitive = declaration.detail(bound)
      const listRoute = definition.list?.route
      const backTo = declaration.backTo === undefined ? routeTarget(listRoute) : declaration.backTo
      const searchParameters = { ...(primitive.searchParameters ?? {}), ...(binding.searchParameters ?? {}) }
      const accessGuard: SourceGuard<IdentityRecord<TIdentityFunction>, RecordLoadContext> = {
        beforeLoad(context) {
          bindRecordContext(resourceKey, 'detail', bound.id, context)
          assertAllowed(resourceKey, access, 'detail', declaration.permission, declaration.visible, bound.record)
        },
        record(record) {
          if (!sameIdentity(resolveIdentity(resourceKey, identity, record, 'detail'), bound.id)) throw new Error('[loom] Export loader returned a different record identity.')
          assertAllowed(resourceKey, access, 'detail', declaration.permission, declaration.visible, record)
        },
      }
      const updateRoute = bindRowRoute('update', declaration.updateRoute, definition.update)
      const deleteAction = bindDeleteAction()
      const detailExportConfig = definition.exports?.detail
      const detailExportPermission = isRecord(detailExportConfig) && 'permission' in detailExportConfig
        ? (detailExportConfig.permission as string | null | undefined)
        : undefined
      return {
        ...withoutMembers(declaration, ['permission', 'route', 'visible', 'detail', 'can', 'deleteRecord', 'recordIdentity']),
        ...(updateRoute !== undefined ? { updateRoute } : {}),
        can: canOperation,
        ...(deleteAction ?? {}),
        exportAccess: (record?: IdentityRecord<TIdentityFunction>) =>
          standardAllowed(access, 'detail', declaration.permission, declaration.visible, record ?? bound.record)
          && (detailExportPermission === undefined || standardAllowed(access, 'detail', detailExportPermission, undefined, record ?? bound.record)),
        export: (() => {
          const configuration = detailExportConfig
          if (!configuration || configuration === true) return configuration ?? false
          return { ...configuration, detail: configuration.detail?.(bound) }
        })(),
        ...(backTo !== undefined ? { backTo } : {}),
        detail: {
          ...primitive,
          ...(binding.context !== undefined ? { context: binding.context } : {}),
          searchParameters,
          id: bound.id,
          recordIdentity: identity,
          sourceGuard: primitive.sourceGuard ? composeSourceGuards(accessGuard, primitive.sourceGuard) : undefined,
          resource: resourceKey,
          namespace: primitive.namespace ?? `${resourceKey}.detail.${identityToken(bound.id)}`,
          load: wrapRecordLoad(access, resourceKey, 'detail', declaration.permission, declaration.visible, bound.id, bound.record, primitive.load, searchParameters),
        },
      }
    }
  }

  if (definition.update) {
    const declaration = definition.update
    page.update = (binding: { id: ResourceIdentityValue<TIdentityFunction>; record?: IdentityRecord<TIdentityFunction>; context?: object; initialData?: object; searchParameters?: Record<string, unknown> }) => {
      const bound = snapshotBinding(resourceKey, identity, binding, 'update')
      const namespace = `${resourceKey}.update.${identityToken(bound.id)}`
      const searchParameters = { ...binding.searchParameters }
      const load = associateResourceLoader(async (context: RecordLoadContext) => {
        assertAllowed(resourceKey, access, 'update', declaration.permission, bound.record ? declaration.visible : undefined, bound.record)
        const boundContext = bindRecordContext(resourceKey, 'update', bound.id, context)
        const record = await declaration.load({ ...boundContext, searchParameters: { ...searchParameters, ...context.searchParameters } })
        if (record !== undefined) checkOriginal(record)
        return record
      }, { resource: resourceKey, operation: 'update', id: bound.id, searchParameters })

      function checkOriginal(record: unknown): asserts record is IdentityRecord<TIdentityFunction> {
        if (!isRecord(record) || !sameIdentity(resolveIdentity(resourceKey, identity, record as IdentityRecord<TIdentityFunction>, 'update'), bound.id)) {
          throw new Error('[loom][RESOURCE_IDENTITY_INVALID] Loaded edit record conflicts with its bound id.')
        }
        assertAllowed(resourceKey, access, 'update', declaration.permission, declaration.visible, record as IdentityRecord<TIdentityFunction>)
      }

      return {
        ...formViewProps(declaration, ['load', 'toDraft']),
        form: {
          load,
          id: bound.id,
          resource: resourceKey,
          namespace,
          searchParameters,
          resolve(record: object) {
            checkOriginal(record)
            const original = snapshotRecord(record)
            const context = binding.context ?? {}
            const primitive = declaration.form({ id: bound.id, record: original, context: context as never })
            if (primitive.load !== undefined) throw new Error('[loom][SURFACE_DATA_SOURCE_INVALID] An update form cannot declare another loader.')
            const toDraft = declaration.toDraft as ((record: IdentityRecord<TIdentityFunction>) => object) | undefined
            return {
              ...primitive,
              ...(binding.context !== undefined ? { context: binding.context } : {}),
              initialData: { ...(toDraft ? toDraft(original) : original), ...primitive.initialData, ...binding.initialData },
              id: bound.id,
              resource: resourceKey,
              namespace: primitive.namespace ?? namespace,
              submit: wrapSubmit(runtime, resourceKey, 'update', declaration.permission, declaration.visible, identity, bound.id, original, primitive.submit, binding.context ?? primitive.context, declaration.invalidates),
            }
          },
        },
      }
    }
  }

  if (definition.delete) {
    const declaration = definition.delete
    page.delete = (binding: { id: ResourceIdentityValue<TIdentityFunction>; record: IdentityRecord<TIdentityFunction> }) => {
      const bound = snapshotBinding(resourceKey, identity, binding, 'delete')
      return {
        can: () => standardAllowed(access, 'delete', declaration.permission, declaration.visible, bound.record),
        route: declaration.route,
        run: () => runDelete(runtime, resourceKey, declaration, bound),
      }
    }
  }

  return page
}
