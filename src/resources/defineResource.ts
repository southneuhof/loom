import { prepareResource } from './bindResource'
import { bindResourceRead } from './sourceMetadata'
import { invalidateResourceData } from '../query/client'
import type { ContextRequirements } from '../contracts/contextRequirements'
import type { FormDraft, FormFieldsContext } from '../forms/contracts'
import type { ResourceRuntime } from '../adapters/resourceRuntime'
import type {
  BoundCustomActions,
  BoundResource,
  ContextBinding,
  DefinedResource,
  FormInputOf,
  IdentityRecord,
  ResourceBoundOperations,
  ResourceDefinitionGuard,
  ResourceDefinitionInput,
  ResourceExportDetailFactory,
  ResourceExportSource,
  ResourceExportTableShape,
  ResourceIdentityFunction,
  ResourceIdentityValue,
  ResourcePermissions,
  ResourceReadAction,
  ResourceReads,
  ResourceUpdateDeclaration,
  ResourceUpdatePage,
  UpdateFormBag,
} from './operations'

type ReadDefinition<TActions> = { key: string; actions: TActions; identity?: never }

type PageDefinition<TIdentity extends ResourceIdentityFunction> = Omit<ResourceDefinitionInput<TIdentity>, 'exports' | 'update'>
type ActionsOf<TDefinition> = TDefinition extends { actions: infer TActions } ? TActions : Record<never, never>

type Resource<TDefinition extends { key: string }, TIdentity extends ResourceIdentityFunction, TUpdate extends object = {}> =
  DefinedResource<TDefinition['key'], ActionsOf<TDefinition>, BoundResource<
    ResourceIdentityValue<TIdentity>,
    TDefinition['key'],
    ResourcePermissions<TDefinition>,
    BoundCustomActions<ActionsOf<TDefinition>, ResourceIdentityValue<TIdentity>, IdentityRecord<TIdentity>>,
    ResourceBoundOperations<TDefinition, TIdentity> & TUpdate
  >>

export function defineResource<const TKey extends string, const TActions extends Record<string, ResourceReadAction>>(
  definition: ReadDefinition<TActions> & { key: TKey; list?: never; create?: never; detail?: never; update?: never; delete?: never },
): DefinedResource<TKey, TActions, { key: TKey; actions: ResourceReads<TActions>; invalidate: () => Promise<void> }>

export function defineResource<
  const TIdentity extends ResourceIdentityFunction,
  const TTable extends ResourceExportTableShape,
  const TDetailFactory extends ResourceExportDetailFactory<TIdentity>,
  const TRecord extends IdentityRecord<TIdentity>,
  const TForm extends UpdateFormBag,
  const TDefinition extends PageDefinition<TIdentity>,
  TContext extends object = {},
>(
  definition: TDefinition & { identity: TIdentity; update: ResourceUpdateDeclaration<ResourceIdentityValue<TIdentity>, TRecord, TForm, TContext> } &
    ResourceDefinitionGuard<NoInfer<TDefinition>, TIdentity> & ResourceExportSource<TTable, TIdentity, TDetailFactory>,
): Resource<TDefinition, TIdentity, {
  update: (binding: {
    id: ResourceIdentityValue<TIdentity>
    record?: IdentityRecord<TIdentity>
    initialData?: FormDraft<FormInputOf<TForm>>
    searchParameters?: Record<string, unknown>
  } & ContextBinding<ContextRequirements<TContext | FormFieldsContext<TForm['fields']>>>) => ResourceUpdatePage<TForm, ResourceIdentityValue<TIdentity>, TRecord>
}>

export function defineResource<
  const TIdentity extends ResourceIdentityFunction,
  const TTable extends ResourceExportTableShape,
  const TDetailFactory extends ResourceExportDetailFactory<TIdentity>,
  const TDefinition extends PageDefinition<TIdentity>,
>(
  definition: TDefinition & { identity: TIdentity; update?: never } &
    ResourceDefinitionGuard<NoInfer<TDefinition>, TIdentity> & ResourceExportSource<TTable, TIdentity, TDetailFactory>,
): Resource<TDefinition, TIdentity>

export function defineResource(
  definition: Parameters<typeof prepareResource>[0] | ReadDefinition<Record<string, ResourceReadAction>>,
): unknown {
  if (definition.identity !== undefined) return prepareResource(definition)
  const { key, actions } = definition
  if (typeof key !== 'string' || key.length === 0) throw new Error('[loom][RESOURCE_IDENTITY_INVALID] Resource key must be a nonempty string.')
  for (const member of Object.keys(definition)) {
    if (member !== 'key' && member !== 'actions') throw new Error(`[loom][SURFACE_OPTION_INVALID] Read resource member "${member}" is not supported.`)
  }
  if (!actions || typeof actions !== 'object' || Array.isArray(actions)) {
    throw new Error('[loom][SURFACE_OPTION_INVALID] Read resource actions must be an object.')
  }
  const reads = Object.fromEntries(Object.entries(actions).map(([name, action]) => {
    if (typeof action !== 'function') throw new Error(`[loom][SURFACE_OPTION_INVALID] Read resource action "${name}" must be callable.`)
    return [name, bindResourceRead(key, name, action)]
  }))
  return {
    key,
    routeAccess: [],
    actions: reads,
    bind: (runtime: ResourceRuntime) => ({
      key,
      actions: reads,
      invalidate: () => invalidateResourceData(runtime.queryClient, { resource: key }),
    }),
  }
}
