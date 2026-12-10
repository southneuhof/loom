import { prepareResource } from './bindResource'
import { bindResourceRead } from './sourceMetadata'
import { invalidateResourceData } from '../query/client'
import type { ContextRequirements } from '../contracts/contextRequirements'
import type { CollectionLoadContext, CollectionResult, MaybePromise, RecordIdentity, RecordLoadContext, ResourceOperation } from '../contracts'
import type { FormDraft, FormFieldsContext } from '../forms/contracts'
import type { ResourceRuntime } from '../adapters/resourceRuntime'
import type {
  BoundCustomActions, BoundResource, ContextBinding, DefinedResource, FormInputOf, IdentityRecord,
  ResourceBoundOperations, ResourceCustomCommand, ResourceDefinitionInput, ResourceDetail, ResourceExports,
  ResourceIdentityFunction, ResourceIdentityValue, ResourcePermissions, ResourceReadAction,
  ResourceReads, ResourceTable, ResourceUpdateDeclaration, ResourceUpdatePage, SchemaRecord, TableQuery, UpdateForm,
} from './operations'

type ReadDefinition<TActions> = { actions: TActions; identity?: never }
type Definition<T extends ResourceIdentityFunction> = ResourceDefinitionInput<IdentityRecord<T>, ResourceIdentityValue<T>>
type Pages<T extends ResourceIdentityFunction> = Omit<Definition<T>, 'update' | 'exports'>
type Actions<T> = T extends { actions: infer TActions } ? TActions : {}
type Resource<T extends { key: string }, TIdentity extends ResourceIdentityFunction, TUpdate extends object = {}> =
  DefinedResource<T['key'], Actions<T>, BoundResource<
    ResourceIdentityValue<TIdentity>, T['key'], ResourcePermissions<T>,
    BoundCustomActions<Actions<T>, ResourceIdentityValue<TIdentity>, IdentityRecord<TIdentity>>,
    ResourceBoundOperations<T, ResourceIdentityValue<TIdentity>, IdentityRecord<TIdentity>> & TUpdate
  >>

type FormSubmit<TForm, TRecord> = (output: SchemaRecord<TForm>, ...args: never[]) => MaybePromise<TRecord>
type SortKeys<T> = string extends keyof T ? string : T extends { sort_by?: infer TKey } ? Extract<TKey, string> : never
type SortColumn<TColumn, TKey, TAllowed> = TColumn extends { sortable?: infer TSortable }
  ? true extends TSortable
    ? TColumn extends { sortKey: TAllowed } ? unknown : TKey extends TAllowed ? { sortKey?: TAllowed } : { sortable?: false }
    : unknown
  : unknown

type ListSource<T extends ResourceTable<TRecord>, TRecord extends object> = {
  load: (context: CollectionLoadContext<never>) => MaybePromise<CollectionResult<SchemaRecord<T>>>
  columns: { [K in keyof T['columns']]: SortColumn<T['columns'][K], K, SortKeys<TableQuery<T>>> }
  query?: TableQuery<T>
}

type DetailSource<T extends ResourceDetail<TRecord>, TRecord extends object> =
  (binding: never) => { load: (context: RecordLoadContext) => MaybePromise<SchemaRecord<T> | undefined> }

type Config<T, TIdentity extends ResourceIdentityFunction> = {
  [K in keyof T]: K extends 'list' ? T[K] extends { table: infer TTable extends ResourceTable<IdentityRecord<TIdentity>> }
    ? { table: ListSource<TTable, IdentityRecord<TIdentity>> } : unknown
    : K extends 'detail' ? T[K] extends { detail: (...args: never[]) => infer TDetail extends ResourceDetail<IdentityRecord<TIdentity>> }
      ? { detail: DetailSource<TDetail, IdentityRecord<TIdentity>> } : unknown
    : K extends 'create' ? T[K] extends { form: infer TForm }
      ? { form: { submit: FormSubmit<TForm, IdentityRecord<TIdentity>> } } : unknown
    : K extends 'actions' ? {
      [A in keyof T[K]]: T[K][A] extends { run: infer TRun extends (...args: never[]) => unknown }
        ? A extends ResourceOperation ? never : ResourceCustomCommand<TRun, ResourceIdentityValue<TIdentity>, IdentityRecord<TIdentity>>
        : ResourceReadAction
    } : K extends keyof Definition<TIdentity> ? unknown : never
}

type DetailFor<T extends ResourceIdentityFunction> = ResourceDetail<IdentityRecord<T>>
type ExportConfig<T extends ResourceIdentityFunction, TTable, TDetail> = {
  list?: { table: TTable }
  detail?: { detail: (binding: never) => TDetail }
  exports?: ResourceExports<NoInfer<TTable>, ResourceIdentityValue<T>, IdentityRecord<T>, NoInfer<TDetail>>
}

export function defineResource<const TKey extends string, const TActions extends Record<string, ResourceReadAction>>(
  definition: ReadDefinition<TActions> & { key: TKey; list?: never; create?: never; detail?: never; update?: never; delete?: never; exports?: never },
): DefinedResource<TKey, TActions, { key: TKey; actions: ResourceReads<TActions>; invalidate: () => Promise<void> }>

export function defineResource<
  const TIdentity extends ResourceIdentityFunction,
  const TTable extends ResourceTable<IdentityRecord<TIdentity>>,
  const TDetail extends DetailFor<TIdentity>,
  const TRecord extends IdentityRecord<TIdentity>,
  const TForm extends UpdateForm,
  const TDefinition extends Pages<TIdentity>,
  TContext extends object = {},
>(
  definition: TDefinition & { identity: TIdentity; update: ResourceUpdateDeclaration<ResourceIdentityValue<TIdentity>, TRecord, TForm, TContext> & {
    form: (binding: never) => { submit: FormSubmit<NoInfer<TForm>, IdentityRecord<TIdentity>> }
  } } & Config<NoInfer<TDefinition>, TIdentity> & ExportConfig<TIdentity, TTable, TDetail>,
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
  const TTable extends ResourceTable<IdentityRecord<TIdentity>>,
  const TDetail extends DetailFor<TIdentity>,
  const TDefinition extends Pages<TIdentity>,
>(
  definition: TDefinition & { identity: TIdentity; update?: never } & Config<NoInfer<TDefinition>, TIdentity> & ExportConfig<TIdentity, TTable, TDetail>,
): Resource<TDefinition, TIdentity>

export function defineResource(
  definition: ResourceDefinitionInput<never, RecordIdentity> | (ReadDefinition<Record<string, ResourceReadAction>> & { key: string }),
): unknown {
  if (definition.identity) return prepareResource(definition)
  const { key, actions } = definition
  const reads = Object.fromEntries(Object.entries(actions).map(([name, action]) => [name, bindResourceRead(key, name, action)]))
  return {
    key,
    routeAccess: [],
    actions: reads,
    bind: (runtime: ResourceRuntime) => ({ key, actions: reads, invalidate: () => invalidateResourceData(runtime.queryClient, { resource: key }) }),
  }
}
