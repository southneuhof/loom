import type { SourceGuard } from './sourceGuard'
import type { ListExportConfiguration, DetailExportConfiguration } from '../exports/contracts'
import type {
  AccessAdapter,
  CollectionLoadContext,
  CollectionResult,
  DetailProps,
  FormDraft,
  FormProps,
  LabelDictionary,
  MaybePromise,
  RecordIdentity,
  RecordLoadContext,
  ResourceOperation,
  TableProps,
} from '../contracts'
import type { DetailViewActions, DetailViewProps, FormViewProps, RecordFormSource, ListFilters, ListViewActions, ListViewProps } from '../contracts/views'
import type { RawSchema, RawSchemaOutput } from '../contracts/schema'
import type { ResourceRuntime } from '../adapters/resourceRuntime'
import type { ResourceRouteRequirement } from './access'
import type { RouteLocationRaw, RouteMap } from 'vue-router'
import type { CompactFormDefinition, FormDefinitionError } from '../forms/definitionTypes'
import type { FormFieldsContext } from '../forms/definitionTypes'
import type { DisplayFieldGuard } from '../display/compatibility'
import type { TableColumnsContext } from '../contracts/tables'
import type { DetailFieldsContext } from '../contracts/details'
import type { ContextRequirements, ContextWithDefault } from '../contracts/contextRequirements'

type RouteRawParams<TName extends keyof RouteMap> = RouteMap[TName]['paramsRaw']
type RouteParamKeys<TName extends keyof RouteMap> = keyof RouteRawParams<TName>
type RequiredRouteParamKeys<TName extends keyof RouteMap> = {
  [TKey in RouteParamKeys<TName>]-?: undefined extends RouteRawParams<TName>[TKey] ? never : TKey
}[RouteParamKeys<TName>]
type OptionalRouteParamKeys<TName extends keyof RouteMap> = Exclude<RouteParamKeys<TName>, RequiredRouteParamKeys<TName>>
type RouteParamValue<TValue> = TValue extends (infer TItem)[] ? TValue | readonly TItem[] : TValue

export type ResourceRouteParams<TName extends keyof RouteMap> = {
  [TKey in RequiredRouteParamKeys<TName>]-?: RouteParamValue<RouteRawParams<TName>[TKey]>
} & {
  [TKey in OptionalRouteParamKeys<TName>]?: RouteParamValue<RouteRawParams<TName>[TKey]>
}

type RouteName = Extract<keyof RouteMap, string>
type ResourceRouteLocation<TName extends RouteName, TIdentity extends RecordIdentity, TParams = ResourceRouteParams<TName>> = [RequiredRouteParamKeys<TName>] extends [never]
  ? { name: TName; params?: TParams | ((id: TIdentity) => TParams) }
  : { name: TName; params: TParams | ((id: TIdentity) => TParams) }
type ResourceStaticRouteLocation<TName extends RouteName, TParams = ResourceRouteParams<TName>> = [RequiredRouteParamKeys<TName>] extends [never]
  ? { name: TName; params?: TParams }
  : { name: TName; params: TParams }

export type ResourceRoute<TIdentity extends RecordIdentity = RecordIdentity> = {
  [TName in RouteName]: ResourceRouteLocation<TName, TIdentity>
}[RouteName]

export type ResourceStaticRoute = {
  [TName in RouteName]: ResourceStaticRouteLocation<TName>
}[RouteName]

export interface ResourceBinding<TIdentity extends RecordIdentity, TRecord extends object> {
  id: TIdentity
  record?: TRecord
}

export type ResourceIdentityFunction = (...args: never[]) => RecordIdentity

export type ResourceIdentityValue<TIdentityFunction extends ResourceIdentityFunction> = ReturnType<TIdentityFunction>

type IdentityFunctionGuard<TIdentityFunction extends ResourceIdentityFunction> =
  Parameters<TIdentityFunction> extends [infer TRecord] ? ([TRecord] extends [never] ? never : [TRecord] extends [object] ? unknown : never) : never

export interface ResourceVisibility<TRecord extends object = Record<string, unknown>> {
  visible?: (context: { record?: TRecord; access: AccessAdapter }) => boolean
}

export interface ResourceListTable<TRecord extends object = object, TQuery extends object = object> extends Omit<TableProps<TRecord, TQuery>, 'data' | 'load' | 'resource'> {
  data?: never
  resource?: never
  load: (context: CollectionLoadContext<TQuery>) => MaybePromise<CollectionResult<TRecord>>
}

export interface ResourceFormBag<TInput extends object = object, TOutput extends object = object, TResult = unknown> extends Omit<
  FormProps<TInput, TOutput, TResult>,
  'modelValue' | 'load' | 'id' | 'resource'
> {
  modelValue?: never
  id?: never
  resource?: never
  load?: (context: RecordLoadContext) => MaybePromise<FormDraft<TInput> | undefined>
  submit: (output: TOutput, scope: { context: object }) => MaybePromise<TResult>
}

export interface ResourceDetailBag<TRecord extends object = object> extends Omit<DetailProps<TRecord>, 'data' | 'load' | 'id' | 'resource'> {
  data?: never
  id?: never
  resource?: never
  load: (context: RecordLoadContext) => MaybePromise<TRecord | undefined>
}

export type ResourceRoutePermission = string | readonly [string, ...string[]] | null

export type ResourceCustomPermission<TRun extends (...args: never[]) => unknown> = string | readonly string[] | ((...args: Parameters<TRun>) => string | readonly string[] | null) | null

export type ResourceReadAction = (context: CollectionLoadContext<never>) => MaybePromise<CollectionResult<object>>

export interface ResourceCustomCommand<
  TRun extends (...args: never[]) => unknown = (...args: never[]) => unknown,
  TIdentity extends RecordIdentity = RecordIdentity,
  TRecord extends object = Record<string, unknown>,
> {
  run: TRun
  permission: ResourceCustomPermission<TRun>
  routePermission?: ResourceRoutePermission
  visible?: (context: { record?: TRecord; access: AccessAdapter }) => boolean
  route?: ResourceRoute<TIdentity>
  invalidates?: readonly string[]
}

export type ResourceCustomContext<TRecord extends object = Record<string, unknown>> = {
  record: TRecord
}

export type ResourceCustomHandle<
  TRun extends (...args: never[]) => unknown,
  TIdentity extends RecordIdentity,
  TRecord extends object,
  TRoute extends ResourceRoute<TIdentity> = ResourceRoute<TIdentity>,
> = {
  can: (...args: Parameters<TRun>) => boolean
  run: (...args: Parameters<TRun>) => Promise<Awaited<ReturnType<TRun>>>
  route?: TRoute
  withContext: (context: ResourceCustomContext<TRecord>) => ResourceCustomHandle<TRun, TIdentity, TRecord, TRoute>
}

type SchemaRecord<TSurface> = TSurface extends { schema: RawSchema<unknown, infer TRecord extends object> } ? TRecord : never

type ListTableShape = {
  sourceGuard?: SourceGuard<object, CollectionLoadContext<object>>
  schema: RawSchema
  columns: Readonly<Record<string, unknown>>
  load: (...args: never[]) => unknown
  data?: never
  resource?: never
  namespace?: string
  searchParameters?: Record<string, unknown>
  query?: object
  context?: object
}

export type FormBagShape = {
  schema: RawSchema
  fields: object
  submit: (...args: never[]) => unknown
  load?: (context: RecordLoadContext) => unknown
  modelValue?: never
  id?: never
  resource?: never
  namespace?: string
  context?: object
  initialData?: object
  searchParameters?: Record<string, unknown>
}

export type UpdateFormBag = FormBagShape & { load?: never }

type DetailBagShape = {
  sourceGuard?: SourceGuard<object, RecordLoadContext>
  schema: RawSchema
  fields: object
  load: (context: RecordLoadContext) => unknown
  data?: never
  id?: never
  resource?: never
  namespace?: string
  context?: object
  searchParameters?: Record<string, unknown>
}

type TableQuery<TTable> = TTable extends { load: (context: CollectionLoadContext<infer TQuery>) => unknown } ? (TQuery extends object ? TQuery : Record<string, unknown>) : Record<string, unknown>

type QuerySortBy<TTable> = TableQuery<TTable> extends { sort_by?: infer TSortBy }
  ? Exclude<TSortBy, null | undefined>
  : never

type QuerySortIsUnbounded<TTable> = string extends keyof TableQuery<TTable>
  ? true
  : string extends QuerySortBy<TTable>
    ? true
    : false

type ResourceColumnSortKey<TKey extends string, TColumn> = 'sortKey' extends keyof TColumn
  ? TColumn extends { sortKey?: infer TSortKey extends string | undefined }
    ? Exclude<TSortKey, undefined> | (undefined extends TSortKey ? TKey : never)
    : TKey
  : TKey

type ResourceSortMemberValid<TTable, TKey extends string, TColumn> = TColumn extends unknown
  ? 'sortable' extends keyof TColumn
    ? TColumn extends { sortable?: infer TSortable }
      ? true extends TSortable
        ? QuerySortIsUnbounded<TTable> extends true
          ? true
          : [ResourceColumnSortKey<TKey, TColumn>] extends [QuerySortBy<TTable>]
            ? true
            : false
        : true
      : true
    : true
  : never

type InvalidResourceSortKeys<TTable, TColumns> = {
  [TKey in keyof TColumns]-?: TKey extends string
    ? [ResourceSortMemberValid<TTable, TKey, TColumns[TKey]>] extends [true]
      ? never
      : TKey
    : never
}[keyof TColumns]

type ResourceSortKeyDiagnostic<TKey extends string> = {
  readonly __sortKeyMustBeAllowedByLoaderQuery: never
  readonly __columnName: TKey
}

type ResourceSortColumnsDiagnostic<TTable, TColumns> = [InvalidResourceSortKeys<TTable, TColumns>] extends [never]
  ? {}
  : {
      columns: {
        [TKey in InvalidResourceSortKeys<TTable, TColumns>]-?: TKey extends string ? ResourceSortKeyDiagnostic<TKey> : never
      }
    }

type ListFilterInput<TList, TQuery extends object> = TList extends { filters: infer TFilters }
  ? TFilters extends { schema: { readonly _input: infer TInput } }
    ? TInput extends object
      ? TInput
      : Partial<TQuery>
    : Partial<TQuery>
  : Partial<TQuery>

type ResourceFormViewProps<TResult> = Omit<FormViewProps<object, object, TResult>, 'form' | 'backTo' | 'defaultTo'> & {
  backTo?: RouteLocationRaw | false
  defaultTo?: RouteLocationRaw | ((result: TResult) => RouteLocationRaw | undefined) | false
}

export type ResourceListDeclaration<TTable extends ListTableShape = ListTableShape, TRecord extends object = Record<string, unknown>, TFilterInput extends object = Partial<TableQuery<TTable>>> = Omit<
  ListViewProps<TRecord, TableQuery<TTable>, TFilterInput>,
  'table' | 'can' | 'deleteRecord' | 'recordIdentity' | 'createRoute' | 'detailRoute' | 'updateRoute' | 'exportAccess'
> & {
  permission: string | null
  route?: ResourceStaticRoute
  visible?: (context: { access: AccessAdapter }) => boolean
  table: TTable
  createRoute?: RouteLocationRaw | false
  detailRoute?: ((record: TRecord) => RouteLocationRaw | undefined) | false
  updateRoute?: ((record: TRecord) => RouteLocationRaw | undefined) | false
}

export type ResourceCreateDeclaration<TForm extends FormBagShape = FormBagShape> = ResourceFormViewProps<ResourceFormResult<TForm>> & {
  permission: string | null
  route?: ResourceStaticRoute
  visible?: (context: { access: AccessAdapter }) => boolean
  invalidates?: readonly string[]
  form: TForm
}

export type ResourceDetailDeclaration<
  TIdentity extends RecordIdentity,
  TIdentityRecord extends object,
  TFactory extends (binding: ResourceBinding<TIdentity, TIdentityRecord>) => DetailBagShape = (binding: ResourceBinding<TIdentity, TIdentityRecord>) => DetailBagShape,
> = Omit<DetailViewProps<TIdentityRecord>, 'detail' | 'backTo' | 'afterDeleteTo' | 'updateRoute' | 'can' | 'deleteRecord' | 'recordIdentity' | 'export' | 'exportAccess'> &
  ResourceVisibility<TIdentityRecord> & {
    permission: string | null
    route?: ResourceRoute<TIdentity>
    detail: TFactory
    backTo?: RouteLocationRaw | false
    afterDeleteTo?: RouteLocationRaw | false
    updateRoute?: ((record: TIdentityRecord) => RouteLocationRaw | undefined) | false
  }

type ResourceRecordLoad<TIdentity extends RecordIdentity, TRecord extends object> =
  (context: RecordLoadContext<TIdentity> & { id: TIdentity }) => MaybePromise<TRecord | undefined>

export type ResourceUpdateDeclaration<
  TIdentity extends RecordIdentity,
  TRecord extends object,
  TForm extends UpdateFormBag = UpdateFormBag,
  TContext extends object = {},
> = ResourceFormViewProps<ResourceFormResult<TForm>> & ResourceVisibility<TRecord> & {
  permission: string | null
  route?: ResourceRoute<TIdentity>
  invalidates?: readonly string[]
  load: ResourceRecordLoad<TIdentity, TRecord>
  form: (binding: { id: TIdentity; record: Readonly<NoInfer<TRecord>>; context: TContext }) => TForm
  toDraft?: (record: Readonly<NoInfer<TRecord>>) => FormDraft<FormInputOf<NoInfer<TForm>>>
}

export type ResourceDeleteDeclaration<TIdentity extends RecordIdentity, TIdentityRecord extends object> = ResourceVisibility<TIdentityRecord> & {
  permission: string | null
  route?: ResourceRoute<TIdentity>
  invalidates?: readonly string[]
  run: (record: TIdentityRecord) => MaybePromise<unknown>
}

export type ResourceDefinitionInput<TIdentityFunction extends ResourceIdentityFunction, TIdentityRecord extends object = IdentityRecord<TIdentityFunction>, TFilterInput extends object = object> = {
  key: string
  identity: TIdentityFunction
  list?: ResourceListDeclaration<ListTableShape, TIdentityRecord, TFilterInput>
  create?: ResourceCreateDeclaration
  detail?: ResourceDetailDeclaration<ResourceIdentityValue<TIdentityFunction>, TIdentityRecord>
  update?: ResourceUpdateDeclaration<ResourceIdentityValue<TIdentityFunction>, TIdentityRecord>
  delete?: ResourceDeleteDeclaration<ResourceIdentityValue<TIdentityFunction>, TIdentityRecord>
  exports?: {
    list?: boolean | ListExportConfiguration<TIdentityRecord, object, object>
    detail?: boolean | (Omit<DetailExportConfiguration<TIdentityRecord, object>, 'detail'> & { detail?: (binding: ResourceBinding<ResourceIdentityValue<TIdentityFunction>, TIdentityRecord>) => Partial<DetailProps<TIdentityRecord, object>> })
  }
  actions?: Record<string, ResourceReadAction | ResourceCustomCommand<(...args: never[]) => unknown, ResourceIdentityValue<TIdentityFunction>, TIdentityRecord>>
}

type ExportDetailRecord<TFactory extends (...args: never[]) => DetailBagShape, TIdentityFunction extends ResourceIdentityFunction> = [SchemaRecord<ReturnType<TFactory>>] extends [never]
  ? IdentityRecord<TIdentityFunction>
  : SchemaRecord<ReturnType<TFactory>>

type ExportTableContext<TTable> = TTable extends { context: infer TContext extends object }
  ? TContext & ContextWithDefault<TableContext<TTable>>
  : ContextWithDefault<TableContext<TTable>>
type ExportDetailContext<TFactory extends (...args: never[]) => DetailBagShape> = ReturnType<TFactory> extends { context: infer TContext extends object }
  ? TContext & ContextWithDefault<DetailContext<ReturnType<TFactory>>>
  : ContextWithDefault<DetailContext<ReturnType<TFactory>>>

type ResourceDetailExportConfiguration<TIdentityFunction extends ResourceIdentityFunction, TFactory extends ResourceExportDetailFactory<TIdentityFunction>> = Omit<
  DetailExportConfiguration<ExportDetailRecord<TFactory, TIdentityFunction>, ExportDetailContext<TFactory>>,
  'detail'
> & {
  detail?: (binding: ResourceBinding<ResourceIdentityValue<TIdentityFunction>, IdentityRecord<TIdentityFunction>>) => DetailExportConfiguration<ExportDetailRecord<TFactory, TIdentityFunction>, ExportDetailContext<TFactory>>['detail']
}

export type ResourceExportSource<TTable extends ListTableShape, TIdentityFunction extends ResourceIdentityFunction, TDetailFactory extends ResourceExportDetailFactory<TIdentityFunction>> = {
  list?: { table: TTable }
  detail?: { detail: TDetailFactory }
  exports?: {
    list?: boolean | ListExportConfiguration<SchemaRecord<NoInfer<TTable>>, TableQuery<NoInfer<TTable>>, ExportTableContext<NoInfer<TTable>>>
    detail?: boolean | ResourceDetailExportConfiguration<TIdentityFunction, NoInfer<TDetailFactory>>
  }
}
export type ResourceExportTableShape = ListTableShape
export type ResourceExportDetailFactory<TIdentityFunction extends ResourceIdentityFunction> = (binding: ResourceBinding<ResourceIdentityValue<TIdentityFunction>, IdentityRecord<TIdentityFunction>>) => DetailBagShape

export type IdentityRecord<TIdentityFunction> = TIdentityFunction extends (record: infer TRecord) => RecordIdentity
  ? [TRecord] extends [never]
    ? object
    : TRecord extends object
      ? TRecord
      : object
  : object

export type FormSubmitResult<TForm> = TForm extends { submit: (...args: never[]) => infer TResult } ? Awaited<TResult> : never

type ResourceFormResult<TForm> = unknown extends FormSubmitResult<TForm> ? never : FormSubmitResult<TForm>

export type FormOutputOf<TForm> = TForm extends { schema: { readonly _output: infer TOutput } } ? (TOutput extends object ? TOutput : never) : never

export type BoundLoad<TLoad> = TLoad extends (context: infer TContext) => infer TResult ? (context: TContext) => Promise<Awaited<TResult>> : never

type TablePageOptionKeys = Exclude<keyof TableProps, 'schema' | 'columns' | 'querySchema' | 'load' | 'data' | 'resource' | 'namespace' | 'labels'>
type TablePageOptions<TTable> = Pick<TTable, Extract<keyof TTable, TablePageOptionKeys>>

type BoundTable<TRecord extends object, TQuery extends object, TColumns extends object, TOptions extends object, TLoad, TContext extends object> = Omit<
  TableProps<TRecord, TQuery, TContext>,
  'schema' | 'columns' | 'querySchema' | 'load' | 'data' | 'resource' | 'namespace'
> & TOptions & {
  schema: RawSchema<object, TRecord>
  querySchema?: RawSchema<object, TQuery>
  columns: TColumns
  load: BoundLoad<TLoad>
  data?: never
  resource: string
  namespace: string
}

type ResourceFormOptionKeys<TForm> = Exclude<keyof TForm, 'schema' | 'fields' | 'sections' | 'labels' | 'validators' | 'submit' | 'load' | 'modelValue' | 'id' | 'resource' | 'namespace' | 'context' | 'initialData' | 'searchParameters'>
type ResourceFormOptions<TForm> = Pick<TForm, ResourceFormOptionKeys<TForm>>
type ResourceFormLoad<TForm, TInput extends object> = TForm extends { load: infer TLoad }
  ? { load: BoundLoad<TLoad> }
  : { load?: BoundLoad<(context: RecordLoadContext) => MaybePromise<FormDraft<TInput> | undefined>> }
type EffectiveFormContext<TFields extends object> = ContextWithDefault<FormFieldsContext<TFields>>
export type ContextBinding<TContext> = [TContext] extends [never] ? { context?: never } : { context: TContext }

type ResourceFormContract<
  TInput extends object,
  TOutput extends object,
  TResult,
  TFields extends object,
  TOptions extends object,
  TContext extends object = EffectiveFormContext<TFields>,
> = CompactFormDefinition<TInput, TOutput, TFields, TContext> & {
  submit: (output: TOutput) => Promise<Awaited<TResult>>
  resource: string
  namespace: string
  context?: TContext
  initialData?: FormDraft<TInput>
  searchParameters?: Record<string, unknown>
} & TOptions

type BoundForm<TForm extends FormBagShape> = TForm extends {
  schema: RawSchema<infer TInput extends object, infer TOutput extends object>
  fields: infer TFields extends object
  submit: (...args: never[]) => unknown
}
  ? ResourceFormContract<TInput, TOutput, ResourceFormResult<TForm>, TFields, ResourceFormOptions<TForm>, EffectiveFormContext<TFields>> & ResourceFormLoad<TForm, TInput>
  : never

export type BoundUpdateForm<TForm extends FormBagShape, TIdentity extends RecordIdentity> = BoundForm<TForm> & {
  id: TIdentity
}

type DetailPageOptionKeys = Extract<keyof DetailProps, 'searchParameters' | 'sections'>
type DetailPageOptions<TDetail> = Pick<TDetail, Extract<keyof TDetail, DetailPageOptionKeys>>

type BoundDetail<TRecord extends object, TFields extends object, TOptions extends object, TLoad, TIdentity extends RecordIdentity, TContext extends object> = Omit<
  DetailProps<TRecord, TContext>,
  'schema' | 'fields' | 'labels' | 'load' | 'data' | 'resource' | 'namespace' | 'id'
> & TOptions & {
  schema: RawSchema<object, TRecord>
  fields: TFields
  labels?: LabelDictionary
  load: BoundLoad<TLoad>
  data?: never
  resource: string
  namespace: string
  id: TIdentity
  context?: TContext
}

type TableContext<TTable> = TTable extends { columns: infer TColumns extends object } ? TableColumnsContext<TColumns> : never
type DetailContext<TDetail> = TDetail extends { fields: infer TFields extends object } ? DetailFieldsContext<TFields> : never
type BoundTableContract<TTable extends ListTableShape, TContext extends object> = BoundTable<SchemaRecord<TTable>, TableQuery<TTable>, TTable['columns'], TablePageOptions<TTable>, TTable['load'], TContext>
type BoundDetailContract<TDetail extends DetailBagShape, TIdentity extends RecordIdentity> = BoundDetail<SchemaRecord<TDetail>, TDetail['fields'], DetailPageOptions<TDetail>, TDetail['load'], TIdentity, ContextWithDefault<DetailContext<TDetail>>>
type RecordBindingOptions<TIdentity extends RecordIdentity, TRecord extends object, TContext, TExtra extends object> = {
  id: TIdentity
  record?: TRecord
} & TExtra & ContextBinding<TContext>
type DetailBindingExtra = { searchParameters?: Record<string, unknown> }
export type FormInputOf<TForm> = TForm extends { schema: RawSchema<infer TInput extends object, object> } ? TInput : object

type CustomName<TActions> = Extract<keyof TActions, string>

type CustomActionRoute<TAction, TIdentity extends RecordIdentity> = 'route' extends keyof TAction
  ? TAction extends { route?: infer TRoute }
    ? Exclude<TRoute, undefined>
    : ResourceRoute<TIdentity>
  : ResourceRoute<TIdentity>

export type BoundCustomActions<TActions, TIdentity extends RecordIdentity, TRecord extends object> = {
  [TKey in CustomName<TActions>]: TActions[TKey] extends ResourceReadAction ? TActions[TKey] : TActions[TKey] extends { run: infer TRun }
    ? TRun extends (...args: never[]) => unknown
      ? ResourceCustomHandle<TRun, TIdentity, TRecord, CustomActionRoute<TActions[TKey], TIdentity>>
      : never
    : never
}

export type ResourcePermissions<TDefinition> = {
  [TKey in Extract<keyof TDefinition, ResourceOperation>]: TDefinition[TKey] extends { permission: infer TPermission } ? TPermission : never
}

type ResultRecord<TValue> = [Awaited<TValue>] extends [object] ? Awaited<TValue> : never
type LoadResult<TLoad> = TLoad extends (...args: never[]) => infer TResult ? Awaited<TResult> : never
type CollectionRecord<TLoad> = LoadResult<TLoad> extends CollectionResult<infer TRecord> ? TRecord : never
type DetailRecord<TDetail> = TDetail extends { load: infer TLoad }
  ? LoadResult<TLoad> extends infer TValue
    ? Exclude<TValue, undefined> extends object
      ? Exclude<TValue, undefined>
      : never
    : never
  : never

type FormSubmitInput<TForm> = TForm extends { submit: (...args: infer TArgs) => unknown } ? (TArgs[0] extends object ? TArgs[0] : never) : never

type FormOutputGuard<TForm> = [FormOutputOf<TForm>] extends [never]
  ? never
  : [FormSubmitInput<TForm>] extends [never]
    ? never
    : [FormOutputOf<TForm>] extends [FormSubmitInput<TForm>]
      ? unknown
      : never

type IdentityRecordGuard<TRecord, TIdentityRecord extends object> = [TRecord] extends [never] ? never : [TRecord] extends [object] ? ([TRecord] extends [TIdentityRecord] ? unknown : never) : never

type OperationRecordGuard<TDefinition, TIdentityRecord extends object> = TDefinition extends { list: { table: infer TTable } }
  ? IdentityRecordGuard<SchemaRecord<TTable>, TIdentityRecord> &
      IdentityRecordGuard<CollectionRecord<TTable extends { load: infer TLoad } ? TLoad : never>, TIdentityRecord> &
      ([CollectionRecord<TTable extends { load: infer TLoad } ? TLoad : never>] extends [SchemaRecord<TTable>] ? unknown : never)
  : unknown

type KeysOfUnion<TValue> = TValue extends unknown ? keyof TValue : never

type NoExtraKeys<TActual, TAllowed extends object> = [TActual] extends [object] ? (Exclude<KeysOfUnion<TActual>, keyof TAllowed> extends never ? unknown : never) : never
type ExtraMemberDiagnostic<TActual, TAllowed extends object> = {
  [TKey in Exclude<KeysOfUnion<TActual>, keyof TAllowed>]: never
}

type SameType<TLeft, TRight> =
  (<T>() => T extends TLeft ? 1 : 2) extends <T>() => T extends TRight ? 1 : 2 ? ((<T>() => T extends TRight ? 1 : 2) extends <T>() => T extends TLeft ? 1 : 2 ? true : false) : false

type PermissionValueMemberValid<TPermission> = TPermission extends null
  ? true
  : TPermission extends string
    ? TPermission extends ''
      ? false
      : true
    : TPermission extends readonly [string, ...string[]]
      ? '' extends TPermission[number]
        ? false
        : true
      : TPermission extends readonly []
        ? false
        : TPermission extends readonly string[]
          ? true
          : false

type PermissionValueValid<TPermission> = EveryTrue<PermissionValueMemberValid<TPermission>>

type EveryTrue<TValue> = [TValue] extends [true] ? true : false

type CustomPermissionMemberValid<TRun, TPermission> = [TPermission] extends [(...args: never[]) => unknown]
  ? TPermission extends (...args: infer TArgs) => infer TResult
    ? TRun extends (...args: never[]) => unknown
      ? SameType<TArgs, Parameters<TRun>> extends true
        ? [TResult] extends [string | readonly string[] | null]
          ? PermissionValueValid<TResult>
          : false
        : false
      : false
    : false
  : [PermissionValueValid<TPermission>] extends [true]
    ? true
    : false

type CustomRoutePermissionMemberValid<TAction> = TAction extends unknown
  ? TAction extends { permission: infer TPermission }
    ? [TPermission] extends [(...args: never[]) => unknown]
      ? TAction extends { route: unknown }
        ? TAction extends { routePermission: infer TRoutePermission }
          ? [TRoutePermission] extends [ResourceRoutePermission] ? PermissionValueValid<TRoutePermission> : false
          : false
        : TAction extends { routePermission: unknown }
          ? false
          : true
      : TAction extends { routePermission: unknown }
        ? false
        : true
    : false
  : false

type CustomActionMemberValid<TAction> = TAction extends unknown
  ? [NoExtraKeys<TAction, ResourceCustomCommand>] extends [never]
    ? false
    : TAction extends { run: infer TRun; permission: infer TPermission }
      ? [TRun] extends [(...args: never[]) => unknown]
        ? [EveryTrue<CustomPermissionMemberValid<TRun, TPermission>>] extends [true]
          ? [EveryTrue<CustomRoutePermissionMemberValid<TAction>>] extends [true]
            ? true
            : false
          : false
        : false
      : false
  : false

type ActionValue<TActions, TKey extends PropertyKey> = TActions extends unknown ? (TKey extends keyof TActions ? TActions[TKey] : never) : never

type ActionKeys<TActions> = KeysOfUnion<TActions>
type InvalidCustomActionKeys<TActions> = {
  [TKey in ActionKeys<TActions>]-?: TKey extends string ? (ActionValue<TActions, TKey> extends ResourceReadAction ? never : TKey extends ResourceOperation ? TKey : [EveryTrue<CustomActionMemberValid<ActionValue<TActions, TKey>>>] extends [true] ? never : TKey) : TKey
}[ActionKeys<TActions>]

type ResourceCustomActionPermissionDiagnostic = {
  readonly __actionPermissionMustMatchRunContract: never
}

type ResourceCustomActionRoutePermissionDiagnostic = {
  readonly __routePermissionMustMatchRoutedDynamicPolicy: never
}

type ResourceCustomActionRunDiagnostic = {
  readonly __actionRunMustBeCallable: never
}

type ResourceCustomActionMapDiagnostic = {
  readonly __actionsMustUseNamedEntries: never
}

type CustomActionDiagnostic<TAction, TKey extends string> = [NoExtraKeys<TAction, ResourceCustomCommand>] extends [never]
  ? ExtraMemberDiagnostic<TAction, ResourceCustomCommand>
  : [TAction] extends [{ run: infer TRun }]
    ? [TRun] extends [(...args: never[]) => unknown]
      ? TAction extends { permission: infer TPermission }
        ? [EveryTrue<CustomActionMemberValid<TAction>>] extends [true]
          ? unknown
          : [EveryTrue<CustomPermissionMemberValid<TRun, TPermission>>] extends [true]
            ? { routePermission: ResourceCustomActionRoutePermissionDiagnostic & { readonly __actionName: TKey } }
            : { permission: ResourceCustomActionPermissionDiagnostic & { readonly __actionName: TKey } }
        : { permission: ResourceCustomActionPermissionDiagnostic & { readonly __actionName: TKey } }
      : { run: ResourceCustomActionRunDiagnostic & { readonly __actionName: TKey } }
    : { run: ResourceCustomActionRunDiagnostic & { readonly __actionName: TKey } }

type ResourceActionEntriesDiagnostic<TActions> = {
  [TKey in InvalidCustomActionKeys<TActions>]-?: TKey extends string
    ? TKey extends ResourceOperation
      ? never
      : CustomActionDiagnostic<ActionValue<TActions, TKey>, TKey>
    : never
}

type ResourceActionsDiagnostic<TActions> = [TActions] extends [object]
  ? [TActions] extends [readonly unknown[]]
    ? ResourceCustomActionMapDiagnostic
    : string extends ActionKeys<TActions>
      ? ResourceCustomActionMapDiagnostic
      : ResourceActionEntriesDiagnostic<TActions>
  : ResourceCustomActionMapDiagnostic

type SubmitContractDiagnostic<TForm, TIdentityRecord extends object> = TForm extends { submit: FormDefinitionError } ? {} :
  ([FormOutputGuard<TForm>] extends [never] ? { submit: { readonly __submitInputMustAcceptSchemaOutput: never } } : {}) &
  ([IdentityRecordGuard<ResultRecord<FormSubmitResult<TForm>>, TIdentityRecord>] extends [never] ? { submit: { readonly __submitResultMustIncludeResourceIdentity: never } } : {})

type FactoryDiagnostic<TFactory, TDiagnostic> = TFactory extends (...args: infer TArgs) => unknown
  ? (...args: TArgs) => TDiagnostic
  : never

type InvalidMember<TKey extends string, TDiagnostic> = keyof TDiagnostic extends never ? {} : { [K in TKey]: TDiagnostic }

type ResourceListDiagnostic<TList> = ExtraMemberDiagnostic<TList, ResourceListDeclaration> &
  (TList extends { table: infer TTable extends ListTableShape }
    ? InvalidMember<'table', ExtraMemberDiagnostic<TTable, ResourceListTable> & ResourceSortColumnsDiagnostic<TTable, TTable['columns']>>
    : {})

type FormDiagnostic<TForm, TRecord extends object> = ExtraMemberDiagnostic<TForm, ResourceFormBag> & SubmitContractDiagnostic<TForm, TRecord>

type ResourceCreateDiagnostic<TCreate, TRecord extends object> = ExtraMemberDiagnostic<TCreate, ResourceCreateDeclaration> &
  (TCreate extends { form: infer TForm } ? InvalidMember<'form', FormDiagnostic<TForm, TRecord>> : {})

type ResourceDetailDiagnostic<TDetail> = ExtraMemberDiagnostic<TDetail, ResourceDetailDeclaration<RecordIdentity, object>> &
  (TDetail extends { detail: infer TFactory extends (...args: never[]) => unknown }
    ? keyof ExtraMemberDiagnostic<ReturnType<TFactory>, ResourceDetailBag> extends never ? {}
      : { detail: FactoryDiagnostic<TFactory, ExtraMemberDiagnostic<ReturnType<TFactory>, ResourceDetailBag>> }
    : {})

type ResourceUpdateDiagnostic<TUpdate, TRecord extends object> = ExtraMemberDiagnostic<TUpdate, ResourceUpdateDeclaration<RecordIdentity, TRecord>> &
  (TUpdate extends { form: infer TFactory extends (...args: never[]) => unknown }
    ? keyof FormDiagnostic<ReturnType<TFactory>, TRecord> extends never ? {}
      : { form: FactoryDiagnostic<TFactory, FormDiagnostic<ReturnType<TFactory>, TRecord>> }
    : {})

type DeclaredOperationDiagnostic<TDefinition, TRecord extends object> = {
  list: ResourceListDiagnostic<TDefinition extends { list: infer TList } ? TList : never>
  create: ResourceCreateDiagnostic<TDefinition extends { create: infer TCreate } ? TCreate : never, TRecord>
  detail: ResourceDetailDiagnostic<TDefinition extends { detail: infer TDetail } ? TDetail : never>
  update: ResourceUpdateDiagnostic<TDefinition extends { update: infer TUpdate } ? TUpdate : never, TRecord>
  delete: ExtraMemberDiagnostic<TDefinition extends { delete: infer TDelete } ? TDelete : never, ResourceDeleteDeclaration<RecordIdentity, TRecord>>
  actions: ResourceActionsDiagnostic<TDefinition extends { actions: infer TActions } ? TActions : never>
}

type ResourceDefinitionDiagnostic<TDefinition, TRecord extends object, TDiagnostics = DeclaredOperationDiagnostic<TDefinition, TRecord>> =
  ExtraMemberDiagnostic<TDefinition, ResourceDefinitionInput<ResourceIdentityFunction>> & {
    [TKey in keyof TDiagnostics & keyof TDefinition as TDefinition extends Record<TKey, unknown>
      ? keyof TDiagnostics[TKey] extends never ? never : TKey
      : never]: TDiagnostics[TKey]
  }

type ResourceShapeGuard<TDefinition, TIdentityRecord extends object> =
  (TDefinition extends { detail: { detail: (...args: never[]) => infer TDetail } }
    ? IdentityRecordGuard<DetailRecord<TDetail>, TIdentityRecord> & IdentityRecordGuard<DetailRecord<TDetail>, SchemaRecord<TDetail>>
    : unknown)

type ExportFieldConfiguration<TEntry> = TEntry extends (...args: never[]) => infer TResult ? TResult : TEntry
type ExportCellConfiguration<TEntry> = ExportFieldConfiguration<TEntry> extends { cell: infer TCell } ? ExportFieldConfiguration<TCell> : ExportFieldConfiguration<TEntry>
type ExportFieldDiagnostics<TRecord extends object, TFields> = {
  [TKey in keyof TFields as TKey extends string
    ? [DisplayFieldGuard<TRecord, TKey, ExportCellConfiguration<TFields[TKey]>>] extends [never] ? TKey : never
    : TKey]: never
}
type ResourceExportDiagnostic<TDefinition> =
  (TDefinition extends { list: { table: infer TTable }; exports: { list: { table: { columns: infer TColumns } } } }
    ? keyof ExportFieldDiagnostics<SchemaRecord<TTable>, TColumns> extends never ? {} : { exports: { list: { table: { columns: ExportFieldDiagnostics<SchemaRecord<TTable>, TColumns> } } } }
    : {}) &
  (TDefinition extends { detail: { detail: (...args: never[]) => infer TDetail }; exports: { detail: { detail: (...args: never[]) => { fields: infer TFields } } } }
    ? keyof ExportFieldDiagnostics<SchemaRecord<TDetail>, TFields> extends never ? {} : { exports: { detail: { detail: (...args: never[]) => { fields: ExportFieldDiagnostics<SchemaRecord<TDetail>, TFields> } } } }
    : {})

export type ResourceDefinitionGuard<TDefinition, TIdentityFunction extends ResourceIdentityFunction> = IdentityFunctionGuard<TIdentityFunction> &
  ([ReturnType<TIdentityFunction>] extends [never] ? never : [ReturnType<TIdentityFunction>] extends [RecordIdentity] ? unknown : never) &
  OperationRecordGuard<TDefinition, IdentityRecord<TIdentityFunction>> &
  ResourceShapeGuard<TDefinition, IdentityRecord<TIdentityFunction>> &
  ResourceDefinitionDiagnostic<TDefinition, IdentityRecord<TIdentityFunction>> &
  ResourceExportDiagnostic<TDefinition>

type ResourceListPagePropKeys = 'title' | 'description' | 'actionLabels' | 'filters' | 'filterControls' | 'bodyVariant' | 'export' | 'createRoute' | 'detailRoute' | 'updateRoute'
type ResourceListPageProps<TList> = Pick<TList, Extract<keyof TList, Exclude<ResourceListPagePropKeys, 'filters'>>>
type ResourceListBindingExtra<TList> = TList extends { table: infer TTable }
  ? { query?: TableQuery<TTable>; searchParameters?: Record<string, unknown> }
  : { searchParameters?: Record<string, unknown> }
type BoundFactory<TContext, TExtra extends object, TResult> = [TContext] extends [never]
  ? (options?: TExtra & ContextBinding<TContext>) => TResult
  : (options: TExtra & { context: TContext }) => TResult
type CreateForm<TCreate> = TCreate extends { form: infer TForm extends FormBagShape } ? TForm : never
type CreateContext<TCreate> = CreateForm<TCreate> extends { fields: infer TFields extends object } ? FormFieldsContext<TFields> : never
type CreateBindingExtra<TCreate> = {
  initialData?: FormDraft<FormInputOf<CreateForm<TCreate>>>
  load?: (context: RecordLoadContext) => MaybePromise<FormDraft<FormInputOf<CreateForm<TCreate>>> | undefined>
  searchParameters?: Record<string, unknown>
}
type ResourceListFilterOptions<TFilters> = Pick<TFilters, Extract<keyof TFilters, 'defaults' | 'label' | 'resetLabel' | 'queryKeys' | 'toDraft'>>
type ResourceListContext<TList> = TList extends { table: infer TTable }
  ? ContextRequirements<
      TableContext<TTable> | (TList extends { filters: infer TFilters }
        ? Exclude<TFilters, undefined> extends { fields: infer TFields extends object } ? FormFieldsContext<TFields> : never
        : never)
    >
  : never
type EffectiveResourceListContext<TList> = ContextWithDefault<ResourceListContext<TList>>
type ResourceListFilterContract<TFilters, TContext extends object> = TFilters extends {
  schema: RawSchema<infer TInput extends object, infer TOutput extends object>
  fields: infer TFields extends object
}
  ? CompactFormDefinition<TInput, TOutput, TFields, TContext> & {
      submit?: never
    } & ResourceListFilterOptions<TFilters>
  : never
type ResourceListFilterProp<TList, TQuery extends object, TFilterInput extends object, TContext extends object> = TList extends { filters: infer TFilters }
  ? { filters: ResourceListFilterContract<Exclude<TFilters, undefined>, TContext> }
  : 'filters' extends keyof TList
    ? { filters?: ResourceListFilterContract<Exclude<TList['filters'], undefined>, TContext> }
    : { filters?: ListFilters<TQuery, TFilterInput, TContext> }
type PageCallback = (...args: never[]) => unknown
type ReplacePageCallback<TSource, TNormalized> = Exclude<TSource, PageCallback> | ([Extract<TSource, PageCallback>] extends [never] ? never : Extract<TNormalized, PageCallback>)
type ResourceFormPageProps<TDeclaration, TResult> = Pick<TDeclaration, Extract<keyof TDeclaration, 'title' | 'description' | 'backTo' | 'successMessage'>> &
  {
    [TKey in Extract<keyof TDeclaration, 'defaultTo' | 'afterSubmit'>]: TKey extends 'defaultTo'
      ? ReplacePageCallback<TDeclaration[TKey], ResourceFormViewProps<TResult>['defaultTo']>
      : ResourceFormViewProps<TResult>['afterSubmit']
  }
type ResourceDetailPagePropKeys = 'title' | 'description' | 'actionLabels' | 'backTo' | 'afterDeleteTo' | 'updateRoute'
type ResourceDetailPageProps<TDeclaration> = Pick<TDeclaration, Extract<keyof TDeclaration, ResourceDetailPagePropKeys>>

export type ResourceListPage<
  TRecord extends object,
  TQuery extends object,
  TFilterInput extends object,
  TTable extends object,
  TPageProps extends object,
  TFilterProps extends object,
  THasDelete extends boolean = false,
> = TPageProps & Partial<Omit<ListViewProps<TRecord, TQuery, TFilterInput>, 'table' | 'can' | 'deleteRecord' | 'recordIdentity' | 'filters'>> & TFilterProps & {
  table: TTable
  can?: ListViewActions<TRecord>['can']
} & (THasDelete extends true
  ? {
      deleteRecord: NonNullable<ListViewActions<TRecord>['deleteRecord']>
      recordIdentity: NonNullable<ListViewActions<TRecord>['recordIdentity']>
    }
  : {
      deleteRecord?: never
      recordIdentity?: never
    })

export type ResourceFormPage<TForm extends object, TResult, TPageProps extends object> = TPageProps & Omit<Partial<ResourceFormViewProps<TResult>>, keyof TPageProps> & {
  form: TForm
}

export type ResourceDetailPage<
  TRecord extends object,
  TDetail extends object,
  TPageProps extends object,
  THasDelete extends boolean = false,
> = TPageProps &
  Partial<Omit<DetailViewProps<TRecord>, 'detail' | 'backTo' | 'afterDeleteTo' | 'can' | 'deleteRecord' | 'recordIdentity'>> & {
    detail: TDetail
    backTo?: RouteLocationRaw | false
    afterDeleteTo?: RouteLocationRaw | false
    can?: DetailViewActions<TRecord>['can']
  } & (THasDelete extends true
    ? {
        deleteRecord: NonNullable<DetailViewActions<TRecord>['deleteRecord']>
        recordIdentity: NonNullable<DetailViewActions<TRecord>['recordIdentity']>
      }
    : {
        deleteRecord?: never
        recordIdentity?: never
      })

type DetailBag<TDetail> = TDetail extends { detail: (...args: never[]) => infer TBag } ? TBag : never

type DeleteResult<TDelete> = TDelete extends { run: (...args: never[]) => infer TResult } ? Awaited<TResult> : never
type DeleteRoute<TDelete, TIdentity extends RecordIdentity> = 'route' extends keyof TDelete
  ? TDelete extends { route?: infer TRoute }
    ? Exclude<TRoute, undefined>
    : ResourceRoute<TIdentity>
  : ResourceRoute<TIdentity>

type BoundDelete<TIdentity extends RecordIdentity, TRecord extends object, TResult, TRoute> = (binding: ResourceBinding<TIdentity, TRecord> & { record: TRecord }) => {
  run: () => Promise<TResult>
  can: () => boolean
  route?: TRoute
}

export type ResourceBoundOperations<TDefinition, TIdentityFunction extends ResourceIdentityFunction> =
  (TDefinition extends { list: infer TList }
    ? TList extends { table: infer TTable extends ListTableShape }
      ? {
          list: BoundFactory<ResourceListContext<TList>, ResourceListBindingExtra<TList>, ResourceListPage<
            SchemaRecord<TTable>,
            TableQuery<TTable>,
            ListFilterInput<TList, TableQuery<TTable>>,
            BoundTableContract<TTable, EffectiveResourceListContext<TList>>,
            ResourceListPageProps<TList>,
            ResourceListFilterProp<TList, TableQuery<TTable>, ListFilterInput<TList, TableQuery<TTable>>, EffectiveResourceListContext<TList>>,
            TDefinition extends { delete: unknown } ? true : false
          >>
        }
      : never
    : {}) &
  (TDefinition extends { create: infer TCreate }
    ? TCreate extends { form: infer TForm extends FormBagShape }
      ? { create: BoundFactory<CreateContext<TCreate>, CreateBindingExtra<TCreate>, ResourceFormPage<BoundForm<TForm>, ResourceFormResult<TForm>, ResourceFormPageProps<TCreate, ResourceFormResult<TForm>>>> }
      : never
    : {}) &
  (TDefinition extends { detail: infer TDetail }
    ? DetailBag<TDetail> extends infer TBag extends DetailBagShape
      ? {
          detail: (binding: RecordBindingOptions<ResourceIdentityValue<TIdentityFunction>, IdentityRecord<TIdentityFunction>, DetailContext<TBag>, DetailBindingExtra>) => ResourceDetailPage<
            DetailRecord<TBag>,
            BoundDetailContract<TBag, ResourceIdentityValue<TIdentityFunction>>,
            ResourceDetailPageProps<TDetail>,
            TDefinition extends { delete: unknown } ? true : false
          >
        }
      : never
    : {}) &
  (TDefinition extends { delete: infer TDelete }
    ? {
        delete: BoundDelete<
          ResourceIdentityValue<TIdentityFunction>,
          IdentityRecord<TIdentityFunction>,
          DeleteResult<TDelete>,
          DeleteRoute<TDelete, ResourceIdentityValue<TIdentityFunction>>
        >
      }
    : {})

export type BoundResource<
  TIdentity extends RecordIdentity,
  TKey extends string,
  TPermissions extends object,
  TActions extends object,
  TOperations extends object,
> = {
  key: TKey
  routeAccess: readonly ResourceRouteRequirement[]
  permissions: TPermissions
  invalidate: (args?: { id?: TIdentity }) => Promise<void>
  actions: TActions
} & TOperations

export type ResourceUpdatePage<TForm extends UpdateFormBag, TIdentity extends RecordIdentity, TRecord extends object> =
  ResourceFormPage<RecordFormSource<BoundUpdateForm<TForm, TIdentity>, TRecord>, ResourceFormResult<TForm>, object>

export type ResourceReads<TActions> = {
  [TKey in keyof TActions as TActions[TKey] extends ResourceReadAction ? TKey : never]: TActions[TKey]
}

export type DefinedResource<TKey extends string, TActions extends object, TBound extends object> = {
  readonly key: TKey
  readonly routeAccess: readonly ResourceRouteRequirement[]
  readonly actions: ResourceReads<TActions>
  bind(runtime: ResourceRuntime): TBound
}
