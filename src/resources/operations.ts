import type { RouteLocationRaw, RouteMap } from 'vue-router'
import type { AccessAdapter, CollectionLoadContext, CollectionResult, MaybePromise, RecordIdentity, RecordLoadContext, ResourceOperation } from '../contracts'
import type { ContextRequirements, ContextWithDefault } from '../contracts/contextRequirements'
import type { ResourceRuntime } from '../adapters/resourceRuntime'
import type { DetailProps, TableProps } from '../components/core/contracts'
import type { DetailViewActions, DetailViewProps, FormViewProps, ListFilters, ListViewProps, RecordFormSource } from '../components/views/contracts'
import type { DetailFieldsContext } from '../details/contracts'
import type { DetailExportConfiguration, ListExportConfiguration } from '../exports/contracts'
import type { FormDefinition, FormDraft, FormFieldsContext, FormValidatorDescriptor } from '../forms/contracts'
import type { FormProps, FormSubmit } from '../forms/props'
import type { RawSchema } from '../schemas/contracts'
import type { TableColumnsContext } from '../tables/contracts'
import type { ResourceRouteRequirement } from './access'

type RouteParams<TName extends keyof RouteMap> = RouteMap[TName]['paramsRaw']
type RequiredParams<TName extends keyof RouteMap> = {
  [K in keyof RouteParams<TName>]-?: undefined extends RouteParams<TName>[K] ? never : K
}[keyof RouteParams<TName>]
type ParamValue<T> = T extends (infer TItem)[] ? readonly TItem[] : T
export type ResourceRouteParams<TName extends keyof RouteMap> =
  { [K in RequiredParams<TName>]-?: ParamValue<RouteParams<TName>[K]> } &
  { [K in Exclude<keyof RouteParams<TName>, RequiredParams<TName>>]?: ParamValue<RouteParams<TName>[K]> }

type RouteName = Extract<keyof RouteMap, string>
type NamedRoute<TName extends RouteName, TParams> = { name: TName } &
  (RequiredParams<TName> extends never ? { params?: TParams } : { params: TParams })
export type ResourceStaticRoute = { [K in RouteName]: NamedRoute<K, ResourceRouteParams<K>> }[RouteName]
export type ResourceRoute<TId extends RecordIdentity = RecordIdentity> = {
  [K in RouteName]: NamedRoute<K, ResourceRouteParams<K> | ((id: TId) => ResourceRouteParams<K>)>
}[RouteName]

export type ResourceBinding<TId extends RecordIdentity, TRecord extends object> = { id: TId; record?: TRecord }
export type ResourceIdentityFunction = (record: never) => RecordIdentity
export type ResourceIdentityValue<T extends ResourceIdentityFunction> = ReturnType<T>
export type IdentityRecord<T extends ResourceIdentityFunction> = Parameters<T>[0] extends object ? Parameters<T>[0] : object
export interface ResourceVisibility<TRecord extends object = Record<string, unknown>> {
  visible?: (context: { record?: TRecord; access: AccessAdapter }) => boolean
}

type Callable = (...args: never[]) => unknown
type Result<T extends Callable> = Awaited<ReturnType<T>>
type Permission = string | null
export type ResourceRoutePermission = Permission | readonly [string, ...string[]]
type CommandPolicy = Permission | readonly string[]
export type ResourceCustomPermission<TRun extends Callable> = CommandPolicy | ((...args: Parameters<TRun>) => CommandPolicy)
export type ResourceReadAction<TRecord extends object = object> = (context: CollectionLoadContext<never>) => MaybePromise<CollectionResult<TRecord>>

export type ResourceCustomCommand<TRun extends Callable = Callable, TId extends RecordIdentity = RecordIdentity, TRecord extends object = Record<string, unknown>> =
  ResourceVisibility<TRecord> & { run: TRun; invalidates?: readonly string[] } & (
    | { permission: CommandPolicy; route?: ResourceRoute<TId>; routePermission?: never }
    | { permission: (...args: Parameters<TRun>) => CommandPolicy; route?: never; routePermission?: never }
    | { permission: (...args: Parameters<TRun>) => CommandPolicy; route: ResourceRoute<TId>; routePermission: ResourceRoutePermission }
  )

export type ResourceCustomContext<TRecord extends object = Record<string, unknown>> = { record: TRecord }
export type ResourceCustomHandle<TRun extends Callable, TId extends RecordIdentity, TRecord extends object, TRoute = ResourceRoute<TId>> = {
  can: (...args: Parameters<TRun>) => boolean
  run: (...args: Parameters<TRun>) => Promise<Result<TRun>>
  route?: TRoute
  withContext: (context: ResourceCustomContext<TRecord>) => ResourceCustomHandle<TRun, TId, TRecord, TRoute>
}

export type ResourceTable<TRecord extends object = object> = Omit<TableProps<TRecord, never, object>, 'columns' | 'load' | 'query' | 'querySchema' | 'resource'> & {
  columns: object
  load: ResourceReadAction<TRecord>
  query?: object
  querySchema?: RawSchema<object, object>
  resource?: never
}
export type ResourceForm = Omit<FormProps<object, object, unknown, string, never>, 'fields' | 'validators' | 'context' | 'submit' | 'modelValue' | 'resource' | 'id'> & {
  fields: object
  validators?: readonly FormValidatorDescriptor<never, never, never>[]
  context?: object
  submit: FormSubmit<never, object, never>
  modelValue?: never
  resource?: never
  id?: never
}
export type UpdateForm = ResourceForm & { load?: never }
export type ResourceDetail<TRecord extends object> = Omit<DetailProps<TRecord, object>, 'fields' | 'load' | 'id' | 'resource'> & {
  fields: object
  load: (context: RecordLoadContext) => MaybePromise<TRecord | undefined>
  id?: never
  resource?: never
}

type FormPageProps<TResult> = Omit<FormViewProps<object, object, TResult>, 'form' | 'backTo' | 'defaultTo'> & {
  backTo?: RouteLocationRaw | false
  defaultTo?: RouteLocationRaw | ((result: TResult) => RouteLocationRaw | undefined) | false
}
type StaticPolicy = { permission: Permission; route?: ResourceStaticRoute; visible?: (context: { access: AccessAdapter }) => boolean }
type RowPolicy<TId extends RecordIdentity, TRecord extends object> = ResourceVisibility<TRecord> & { permission: Permission; route?: ResourceRoute<TId> }

type ManagedActions = 'can' | 'deleteRecord' | 'recordIdentity'
type RowRoute<TRecord> = ((record: TRecord) => RouteLocationRaw | undefined) | false
export type ResourceListDeclaration<TTable extends object = ResourceTable, TRecord extends object = Record<string, unknown>, TFilterInput extends object = object> =
  Omit<ListViewProps<TRecord, Record<string, unknown>, TFilterInput, never>, 'table' | ManagedActions | 'exportAccess' | 'export' | 'createRoute' | 'detailRoute' | 'updateRoute'> & StaticPolicy & {
    table: TTable
    export?: boolean | ListExportConfiguration<TRecord>
    createRoute?: RouteLocationRaw | false
    detailRoute?: RowRoute<TRecord>
    updateRoute?: RowRoute<TRecord>
  }

export type ResourceCreateDeclaration<TForm extends ResourceForm = ResourceForm> = FormPageProps<NoInfer<Result<TForm['submit']>>> & StaticPolicy & {
  invalidates?: readonly string[]
  form: TForm
}

type DetailFactory<TId extends RecordIdentity, TRecord extends object> = (binding: ResourceBinding<TId, TRecord>) => ResourceDetail<TRecord>
export type ResourceDetailDeclaration<TId extends RecordIdentity, TRecord extends object, TFactory extends DetailFactory<TId, TRecord> = DetailFactory<TId, TRecord>> =
  Omit<DetailViewProps<TRecord>, 'detail' | 'export' | 'exportAccess' | 'backTo' | 'afterDeleteTo' | 'updateRoute' | ManagedActions> & RowPolicy<TId, TRecord> & {
    detail: TFactory
    backTo?: RouteLocationRaw | false
    afterDeleteTo?: RouteLocationRaw | false
    updateRoute?: RowRoute<TRecord>
  }

export type ResourceUpdateDeclaration<TId extends RecordIdentity, TRecord extends object, TForm extends UpdateForm = UpdateForm, TContext extends object = {}> =
  FormPageProps<NoInfer<Result<TForm['submit']>>> & RowPolicy<TId, TRecord> & {
    invalidates?: readonly string[]
    load: (context: RecordLoadContext<TId> & { id: TId }) => MaybePromise<TRecord | undefined>
    form: (binding: { id: TId; record: Readonly<NoInfer<TRecord>>; context: TContext }) => TForm
    toDraft?: (record: Readonly<NoInfer<TRecord>>) => FormDraft<FormInputOf<NoInfer<TForm>>>
  }

export type ResourceDeleteDeclaration<TId extends RecordIdentity, TRecord extends object> = RowPolicy<TId, TRecord> & {
  invalidates?: readonly string[]
  run: (record: TRecord) => MaybePromise<unknown>
}

export interface ResourceDefinitionInput<TRecord extends object, TId extends RecordIdentity> {
  key: string
  identity: (record: TRecord) => TId
  list?: ResourceListDeclaration<ResourceTable<TRecord>, TRecord>
  create?: ResourceCreateDeclaration
  detail?: ResourceDetailDeclaration<TId, TRecord>
  update?: ResourceUpdateDeclaration<TId, TRecord, UpdateForm, never>
  delete?: ResourceDeleteDeclaration<TId, TRecord>
  actions?: Record<string, ResourceReadAction | ResourceCustomCommand<Callable, TId, TRecord>>
  exports?: ResourceExports<ResourceTable<TRecord>, TId, TRecord, ResourceDetail<TRecord>>
}

export type TableQuery<T> = T extends { load: (...args: infer TArgs) => unknown }
  ? TArgs extends [CollectionLoadContext<infer TQuery extends object>, ...unknown[]] ? TQuery : Record<string, unknown>
  : Record<string, unknown>
export type SchemaRecord<T> = T extends { schema: RawSchema<unknown, infer TRecord extends object> } ? TRecord : never
export type FormInputOf<T> = T extends { schema: RawSchema<infer TInput extends object> } ? TInput : object
type ColumnsContext<T> = T extends { columns: infer TColumns extends object } ? TableColumnsContext<TColumns> : never
type FieldsContext<T> = T extends { fields: infer TFields extends object } ? FormFieldsContext<TFields> : never
type DetailContext<T> = T extends { fields: infer TFields extends object } ? DetailFieldsContext<TFields> : never
type SurfaceContext<T, TFallback> = ContextWithDefault<TFallback> & (T extends { context: infer TContext } ? TContext : unknown)

export type ResourceExports<TTable, TId extends RecordIdentity, TRecord extends object, TDetail,
  TDetailConfig = DetailExportConfiguration<SchemaRecord<TDetail>, SurfaceContext<TDetail, DetailContext<TDetail>>>> = {
  list?: boolean | ListExportConfiguration<SchemaRecord<TTable>, TableQuery<TTable>, SurfaceContext<TTable, ColumnsContext<TTable>>>
  detail?: boolean | (Omit<TDetailConfig, 'detail'> & {
    detail?: (binding: ResourceBinding<TId, TRecord>) => TDetailConfig extends { detail?: infer TSource } ? TSource : never
  })
}

type Member<T, K extends PropertyKey> = K extends keyof T ? T[K] : never
type BoundLoad<T> = T extends (context: infer TContext) => infer TResult
  ? ((context: TContext) => Promise<Awaited<TResult>>) & Pick<T, keyof T> : never
type BoundSource<T, TContext> = Omit<T, 'schema' | 'load' | 'context' | 'resource' | 'namespace'> & {
  schema: RawSchema<object, SchemaRecord<T>>
  load: BoundLoad<Member<T, 'load'>>
  context?: ContextWithDefault<TContext>
  resource: string
  namespace: string
}

type BoundForm<T extends ResourceForm, TContext extends object = ContextWithDefault<FieldsContext<T>>> =
  Omit<FormDefinition<FormInputOf<T>, SchemaRecord<T>, unknown, string, TContext>, 'fields' | 'submit'> & { readonly fields: T['fields'] } &
  Omit<T, 'schema' | 'fields' | 'sections' | 'labels' | 'validators' | 'submit' | 'context' | 'load' | 'initialData' | 'resource' | 'namespace'> & {
    submit: (output: SchemaRecord<T>, scope?: { outputs: import('../forms/draft').FormOutputs }) => Promise<Result<T['submit']>>
    context?: TContext
    initialData?: FormDraft<FormInputOf<T>>
    namespace: string
    resource: string
  }
type DraftLoader<T> = (context: RecordLoadContext) => MaybePromise<FormDraft<FormInputOf<T>> | undefined>
type CreateLoad<T> = T extends { load: Callable } ? { load: BoundLoad<T['load']> } : { load?: BoundLoad<DraftLoader<T>> }

export type ContextBinding<T> = [T] extends [never] ? { context?: never } : { context: T }
type SourceOptions = { searchParameters?: Record<string, unknown> }
type Factory<TContext, TOptions, TPage> = [TContext] extends [never]
  ? (options?: TOptions & ContextBinding<TContext>) => TPage
  : (options: TOptions & ContextBinding<TContext>) => TPage

type BoundFilters<T> = T extends { fields: infer TFields extends object }
  ? Omit<FormDefinition<FormInputOf<T>, SchemaRecord<T>, unknown, string, ContextWithDefault<FieldsContext<T>>>, 'fields' | 'submit'> & { readonly fields: TFields } & Omit<T, 'schema' | 'fields' | 'sections' | 'labels' | 'validators'> & { submit?: never }
  : T
type ListContext<TList, TTable> = ContextRequirements<ColumnsContext<TTable> | FieldsContext<NonNullable<Member<TList, 'filters'>>>>
type ListPage<TList, TTable, TDelete> = Omit<TList, 'permission' | 'route' | 'visible' | 'table' | 'filters'> &
  Pick<Partial<ListViewProps<SchemaRecord<TTable>, TableQuery<TTable>>>, 'export' | 'exportAccess'> & {
    createRoute?: RouteLocationRaw | false
    detailRoute?: RowRoute<SchemaRecord<TTable>>
    updateRoute?: RowRoute<SchemaRecord<TTable>>
    table: BoundSource<TTable, ListContext<TList, TTable>>
  } & (TList extends { filters: infer TFilters } ? { filters: BoundFilters<TFilters> } : { filters?: ListFilters<TableQuery<TTable>> }) &
  RowActions<SchemaRecord<TTable>, TDelete>

type RowActions<TRecord extends object, TDelete> = Pick<DetailViewActions<TRecord>, 'can'> &
  ([TDelete] extends [never] ? { deleteRecord?: never; recordIdentity?: never } : Required<Pick<DetailViewActions<TRecord>, 'deleteRecord' | 'recordIdentity'>>)

type FormPage<TForm extends ResourceForm, TSource> = FormPageProps<Result<TForm['submit']>> & { form: TSource }
type CreatePage<TCreate, TForm extends ResourceForm> = FormPage<TForm, BoundForm<TForm> & CreateLoad<TForm>> &
  Pick<TCreate, Extract<keyof TCreate, 'title' | 'description' | 'backTo' | 'successMessage'>>
type DetailPage<TDeclaration, TDetail, TId extends RecordIdentity, TDelete> =
  Omit<TDeclaration, 'permission' | 'route' | 'visible' | 'detail'> &
  Omit<DetailViewProps<SchemaRecord<TDetail>, ContextWithDefault<DetailContext<TDetail>>>, 'detail' | 'backTo' | 'afterDeleteTo' | 'updateRoute' | ManagedActions> &
  { backTo?: RouteLocationRaw | false; afterDeleteTo?: RouteLocationRaw | false; updateRoute?: RowRoute<SchemaRecord<TDetail>>; detail: BoundSource<TDetail, DetailContext<TDetail>> & { id: TId; recordIdentity: (record: SchemaRecord<TDetail>) => TId } } &
  RowActions<SchemaRecord<TDetail>, TDelete>

export type ResourceBoundOperations<TDefinition, TId extends RecordIdentity, TRecord extends object> = {
  [K in keyof TDefinition as K extends Exclude<ResourceOperation, 'update'> ? K : never]:
    TDefinition[K] extends { table: infer TTable } ? Factory<ListContext<TDefinition[K], TTable>, SourceOptions & { query?: TableQuery<TTable> }, ListPage<TDefinition[K], TTable, Member<TDefinition, 'delete'>>> :
    TDefinition[K] extends { form: infer TForm extends ResourceForm } ? Factory<FieldsContext<TForm>, SourceOptions & { initialData?: FormDraft<FormInputOf<TForm>>; load?: DraftLoader<TForm> }, CreatePage<TDefinition[K], TForm>> :
    TDefinition[K] extends { detail: (...args: never[]) => infer TDetail } ? (binding: ResourceBinding<TId, TRecord> & ContextBinding<DetailContext<TDetail>> & SourceOptions) => DetailPage<TDefinition[K], TDetail, TId, Member<TDefinition, 'delete'>> :
    TDefinition[K] extends { run: infer TRun extends Callable } ? (binding: { id: TId; record: TRecord }) => {
      run: () => Promise<Result<TRun>>
      can: () => boolean
      route?: TDefinition[K] extends { route: infer TRoute } ? TRoute : ResourceRoute<TId>
    } : never
}

export type ResourceUpdatePage<TForm extends UpdateForm, TId extends RecordIdentity, TRecord extends object> =
  FormPage<TForm, RecordFormSource<Omit<BoundForm<TForm>, 'id' | 'load'> & { id: TId }, TRecord>>

export type BoundResource<TId extends RecordIdentity, TKey extends string, TPermissions extends object, TActions extends object, TOperations extends object> = TOperations & {
  key: TKey
  routeAccess: readonly ResourceRouteRequirement[]
  permissions: TPermissions
  invalidate: (args?: { id?: TId }) => Promise<void>
  actions: TActions
}

export type ResourcePermissions<T> = {
  [K in keyof T as K extends ResourceOperation ? K : never]: Member<T[K], 'permission'>
}
export type BoundCustomActions<T, TId extends RecordIdentity, TRecord extends object> = {
  [K in keyof T]: T[K] extends ResourceReadAction ? T[K] : T[K] extends { run: infer TRun extends Callable }
    ? ResourceCustomHandle<TRun, TId, TRecord, T[K] extends { route: infer TRoute } ? TRoute : ResourceRoute<TId>>
    : never
}
export type ResourceReads<T> = { [K in keyof T as T[K] extends ResourceReadAction ? K : never]: T[K] }
export type DefinedResource<TKey extends string, TActions extends object, TBound extends object> = {
  readonly key: TKey
  readonly routeAccess: readonly ResourceRouteRequirement[]
  readonly actions: ResourceReads<TActions>
  bind(runtime: ResourceRuntime): TBound
}
