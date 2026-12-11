# Loom and web framework catalog

Generated from source by `node scripts/generate-framework-catalog.mjs`. Do not edit by hand.

See the [public Loom entry point](src/index.ts) for the complete root export list.

## Views and core components

| Component | Models and props | Slots | Source |
|---|---|---|---|
| `ListView` | `title`, `description`, `actionLabels`, `filters`, `filterControls`, `bodyVariant`, `exportAccess`, `export`, `table`, `resource`, `scope`, `namespace`, `context`, `query`, `tree`, `createRoute`, `detailRoute`, `updateRoute`, `can`, `deleteRecord`, `recordIdentity` | `cell:${string}`, `collection`, `row-actions-view`, `row-actions-edit`, `row-actions-delete`, `create-action`, `resource-action`, `export-action`, `column-dialog`, `header`, `empty`, `filters`, `context`, `toolbar`, `body`, `footer`, `row-actions` | `packages/loom/src/components/views/ListView.vue` |
| `DetailView` | `detail`, `resource`, `id`, `scope`, `context`, `exportAccess`, `export`, `title`, `description`, `actionLabels`, `backTo`, `updateRoute`, `can`, `deleteRecord`, `recordIdentity`, `afterDeleteTo` | `header`, `title`, `description`, `export-action`, `edit-action`, `delete-action`, `controls`, `loading`, `error`, `empty`, `read-error`, `body`, `[dynamic]` | `packages/loom/src/components/views/DetailView.vue` |
| `FormView` | `form`, `resource`, `mode`, `id`, `scope`, `initialData`, `context`, `disabled`, `beforeSubmit`, `title`, `description`, `backTo`, `defaultTo`, `completion`, `afterSubmit`, `successMessage` | `header`, `controls`, `saved`, `loading`, `load-error`, `body`, `[dynamic]`, `actions`, `footer` | `packages/loom/src/components/views/FormView.vue` |
| `PageHeader` | `title`, `description`, `backTo`, `backLabel` | `header`, `title`, `description`, `toolbar`, `controls`, `subbar` | `packages/loom/src/components/views/PageHeader.vue` |
| `Table` | `namespace`, `querySchema`, `pagination`, `pageSizeOptions`, `defaultPageSize`, `reorderable`, `schema`, `columns`, `labels`, `context`, `density`, `minColumnWidth`, `maxColumnWidth`, `visibleColumns`, `columnSizing`, `rowKey`, `footerRows`, `data`, `load`, `source`, `meta`, `searchParameters`, `resource`, `query`, `sourceGuard` | `collection`, `loading`, `error`, `empty`, `row-prefix`, `row-actions`, `pagination-summary`, `page-size-control`, `cell:${string}` | `packages/loom/src/components/core/Table.vue` |
| `TreeTable` | `namespace`, `querySchema`, `pagination`, `pageSizeOptions`, `defaultPageSize`, `schema`, `columns`, `labels`, `context`, `density`, `minColumnWidth`, `maxColumnWidth`, `visibleColumns`, `columnSizing`, `footerRows`, `data`, `load`, `source`, `meta`, `searchParameters`, `resource`, `query`, `sourceGuard`, `rowKey`, `children`, `treeColumn`, `expandedKeys`, `defaultExpandedKeys`, `subtreeFooterRows` | `collection`, `loading`, `error`, `empty`, `row-prefix`, `row-actions`, `pagination-summary`, `page-size-control`, `cell:${string}` | `packages/loom/src/components/core/TreeTable.vue` |
| `TableContent` | `namespace`, `querySchema`, `pagination`, `pageSizeOptions`, `defaultPageSize`, `reorderable`, `schema`, `columns`, `labels`, `context`, `density`, `minColumnWidth`, `maxColumnWidth`, `visibleColumns`, `columnSizing`, `rowKey`, `footerRows`, `records`, `meta`, `resultContext`, `loading`, `error`, `empty`, `query`, `refresh`, `updateQuery`, `tree` | `row-prefix`, `[dynamic]`, `row-actions`, `loading`, `error`, `empty`, `collection`, `pagination-summary`, `page-size-control` | `packages/loom/src/components/core/TableContent.vue` |
| `Detail` | `schema`, `fields`, `sections`, `labels`, `context`, `data`, `load`, `source`, `sourceGuard`, `recordIdentity`, `id`, `searchParameters`, `resource`, `namespace` | `loading`, `error`, `empty`, `read-error`, `[dynamic]` | `packages/loom/src/components/core/Detail.vue` |
| `Form` | `schema`, `fields`, `sections`, `labels`, `validators`, `modelValue`, `initialData`, `load`, `id`, `resource`, `namespace`, `searchParameters`, `context`, `normalizeError`, `disabled`, `submitLabel`, `submittingLabel`, `beforeSubmit`, `original`, `submit` | `loading`, `load-error`, `[dynamic]`, `actions` | `packages/loom/src/components/core/Form.vue` |

Set `footerRows` on Table, TreeTable, or TableContent and `list.footerRows` on a resource ListView. Each `TableFooterRow` has a key and a `cells` map keyed by data column, or one `fullWidth` cell. The table aligns cells with visible data columns and accounts for prefix and actions columns.

For tree subtotals, set `subtreeFooterRows({ record, index, tree })` to return rows that follow the last visible descendant.

## Material 3 UI controls

Import Material 3 controls from `@southneuhof/loom-m3-vue`. See the [Loom M3 Vue catalog](https://github.com/southneuhof/loom-m3/blob/main/packages/loom-m3-vue/CATALOG.md) for component APIs.

## Base and composite components

Import `Icon` from `@southneuhof/loom`. Set `name` to a bare RemixIcon name such as `filter`, `information`, `more-2`, `edit`, `delete-bin`, `eye`, `add`, `download`, or `arrow-right-up`. `Icon` adds the `ri-` prefix and the `-line` or `-fill` suffix.

Import `ViewTabs` from `@southneuhof/loom` for local view switches or routed navigation. Use Loom `StatusChip` for semantic display statuses.

| Component | Models and props | Slots | Source |
|---|---|---|---|
| `Icon` | `fill`, `size`, `name` | - | `packages/loom/src/components/base/Icon.vue` |
| `ImagePreview` | `imageURL`, `thumbnailURL`, `asset`, `isOpen`, `square`, `disableControls` | `trigger`, `actions`, `image-thumbnail`, `image-detail`, `image-description`, `no-image` | `packages/loom/src/components/base/ImagePreview.vue` |
| `ImagePreviewMulti` | `images`, `assets`, `isOpen`, `disableControls` | `trigger`, `actions`, `no-image` | `packages/loom/src/components/base/ImagePreviewMulti.vue` |
| `Loader` | `variant`, `size`, `contained`, `modelValue`, `max`, `label` | - | `packages/loom/src/components/base/Loader.vue` |
| `LoadingState` | `size`, `label` | - | `packages/loom/src/components/base/LoadingState.vue` |
| `StatusChip` | `color`, `variant`, `interactive` | `default` | `packages/loom/src/components/base/StatusChip.vue` |
| `Toast` | `type` | `default` | `packages/loom/src/components/base/Toast.vue` |
| `ConfirmationDialog` | `title`, `message`, `actions`, `onConfirm`, `onCancel`, `onSuccess`, `onError`, `disabled` | `trigger`, `icon`, `title`, `description` | `packages/loom/src/components/composites/ConfirmationDialog.vue` |
| `DialogForm` | `v-model:open`, `schema`, `fields`, `sections`, `labels`, `validators`, `modelValue`, `initialData`, `load`, `id`, `resource`, `namespace`, `searchParameters`, `context`, `normalizeError`, `disabled`, `submitLabel`, `submittingLabel`, `beforeSubmit`, `original`, `submit`, `open`, `title`, `description`, `closeOnSubmitted`, `beforeClose`, `cancelLabel` | `trigger`, `title`, `description`, `header`, `[dynamic]`, `actions`, `footer` | `packages/loom/src/components/composites/DialogForm.vue` |
| `IframePreviewDialog` | `url`, `title` | `trigger`, `title` | `packages/loom/src/components/composites/IframePreviewDialog.vue` |
| `ViewTabs` | `label`, `variant`, `orientation`, `items`, `modelValue`, `record` | `panel` | `packages/loom/src/components/composites/ViewTabs.vue` |
| `LookupInput` | `v-model`, `table`, `context`, `loadDetail`, `searchParameters`, `namespace`, `view`, `multi`, `pick`, `placeholder`, `field`, `label`, `helperMessage`, `error`, `disabled`, `required`, `data`, `load`, `source` | `trigger` | `packages/loom/src/components/composites/form-inputs/LookupInput.vue` |
| `TableInput` | `v-model`, `mode`, `fields`, `createRow`, `addLabel`, `table`, `disabled`, `field`, `label`, `helperMessage`, `error`, `required`, `context`, `form`, `toDraft`, `reorderable`, `rowKey` | `[dynamic]`, `create-button`, `table` | `packages/loom/src/components/composites/form-inputs/TableInput.vue` |

## High-traffic component contracts

See each declaration for constraints on combinations of props.

### [ListView](src/components/views/ListView.vue)

- Props (`ListViewProps<TRecord, TQuery, TFilterInput, TContext, TId>`) `title?: string`, `description?: string`, `actionLabels?: Partial<Record<'create' | 'view' | 'edit' | 'delete', string>>`, `filters?: ListFilters<TQuery, TFilterInput, TContext>`, `filterControls?: ListViewFilterControls`, `bodyVariant?: ListViewBodyVariant`, `exportAccess?: (record?: TRecord) => boolean`, `export?: ListExportConfiguration<TRecord, TQuery, TContext> | boolean`, `table?: TableProps<TRecord, TQuery, TContext>`, `resource?: Resource<TRecord, TId, TQuery, TContext>`, `scope?: Record<string, unknown>`, `namespace?: QueryNamespace`, `context?: TContext`, `query?: TQuery`, `tree?: TreePresentationOptions<TRecord>`, `createRoute?: RouteTarget | false`, `detailRoute?: ((record: TRecord) => RouteTarget | undefined) | false`, `updateRoute?: ((record: TRecord) => RouteTarget | undefined) | false`, `can?: (operation: ResourceOperation, record?: TRecord) => boolean`, `deleteRecord?: (record: TRecord) => Promise<unknown>`, `recordIdentity?: (record: TRecord) => RecordIdentity`, `deleteRecord?: undefined`, `recordIdentity?: never`
- Slots `cell:${string}: { value: unknown; record: TRecord; field: unknown; index: number }`, `collection: CollectionSlotProps<TRecord, TQuery> & { actions?: ListViewSlotActions<TRecord>; rowActions: typeof RowActions; exportControls: ExportControls }`, `row-actions-view: { record: TRecord; can?: ListViewActions<TRecord>["can"]; target: RouteTarget }`, `row-actions-edit: { record: TRecord; can?: ListViewActions<TRecord>["can"]; target: RouteTarget }`, `row-actions-delete: { record: TRecord; can?: ListViewActions<TRecord>["can"]; deleteRecord?: ListViewSlotActions<TRecord>["deleteRecord"]; deleteState: ListViewDeleteState }`, `create-action: { can?: ListViewActions<TRecord>["can"]; target: RouteTarget }`, `resource-action: { exportControls: ExportControls }`, `export-action: { exportControls: ExportControls }`, `column-dialog: { columns: typeof columnFields.value; reset: () => void }`, `header: { exportControls: ExportControls }`, `empty`, `filters: FilterSlotProps { draft, issues, validating, setValue, validate, reset, setError, errorFor, touched, touch, field }`, `context: ListViewContextSlotProps { draft, issues, validating, setValue, validate, reset, setError, errorFor, touched, touch, field, context, loading, error, query }`, `toolbar: { exportControls: ExportControls } & FilterSlotProps`, `body: CollectionSlotProps<TRecord, TQuery> & { setQuery: (patch: QueryValues) => void; replaceQuery: (values: QueryValues) => void; table: TableContentProps<TRecord, TQuery, TContext>; exportControls: ExportControls }`, `footer: { exportControls: ExportControls }`, `row-actions: { record: TRecord }`
- Events `update:query(query: QueryValues)`, `export-error(error: unknown)`, `row-reorder(payload: RowReorderPayload<TRecord>)`

### [DetailView](src/components/views/DetailView.vue)

- Props (`DetailViewProps<TRecord, TContext, TId>`) `detail?: DetailProps<TRecord, TContext>`, `resource?: Resource<TRecord, TId, any, TContext>`, `id?: TId`, `scope?: Record<string, unknown>`, `context?: TContext`, `exportAccess?: (record?: TRecord) => boolean`, `export?: DetailExportConfiguration<TRecord, TContext> | boolean`, `title?: string`, `description?: string`, `actionLabels?: Partial<Record<'edit' | 'delete', string>>`, `backTo?: RouteTarget | false`, `updateRoute?: ((record: TRecord) => RouteTarget | undefined) | false`, `can?: (operation: ResourceOperation, record?: TRecord) => boolean`, `deleteRecord?: (record: TRecord) => Promise<unknown>`, `recordIdentity?: (record: TRecord) => RecordIdentity`, `afterDeleteTo?: RouteTarget | false`
- Slots `header: { can, deleteRecord, record, loading, error, refresh, exportControls, updateTarget, deleteState }`, `title: { can, deleteRecord, record, loading, error, refresh, exportControls, updateTarget, deleteState }`, `description: { can, deleteRecord, record, loading, error, refresh, exportControls, updateTarget, deleteState }`, `export-action: { exportControls }`, `edit-action: { record, can, target }`, `delete-action: { record, can, deleteRecord, deleteState }`, `controls: { can, deleteRecord, record, loading, error, refresh, exportControls, updateTarget, deleteState }`, `loading`, `error: { error, refresh }`, `empty`, `read-error: { error, refresh }`, `body: { record, exportControls, detail }`, `[dynamic]: { ...slotProps ?? {} }`

### [FormView](src/components/views/FormView.vue)

- Props (`FormViewProps<TInput, TOutput, TResult, TKeys, TContext, TFields, TRecord, TId>`) `form?: FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>`, `resource?: Resource<TRecord, TId, any, any>`, `mode?: 'create' | 'edit'`, `id?: TId`, `scope?: Record<string, unknown>`, `initialData?: FormDraft<TInput>`, `context?: TContext`, `disabled?: boolean`, `beforeSubmit?: import('../../forms/props').BeforeSubmit<TInput, TOutput, TRecord>`, `title?: string`, `description?: string`, `backTo?: RouteTarget | false`, `defaultTo?: RouteTarget | ((result: TResult) => RouteTarget | undefined) | false`, `completion?: FormCompletion<TResult>`, `afterSubmit?: (context: AfterSubmitContext<TResult>) => MaybePromise<void>`, `successMessage?: string | false`
- Slots `input:${Key}: FormInputSlotProps<I, Key> { value, draft, field, setValue, setError, error, controlBindings, touched, disabled, validating, formValidating }`, `loading`, `load-error: { readonly error: SubmitError; readonly refresh: () => Promise<void> }`, `actions: FormActionSlotProps<I, O, R, C> { submit, reset, refresh, submitting, submitPending, postWriteError, validating, dirty, inputPending }`, `saved: { readonly result: TResult; readonly values: Readonly<Record<string, unknown>>; readonly retryNavigation: () => Promise<void> }`, `header`, `controls`, `body: { readonly form: FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields> }`, `footer: { readonly draft: FormDraftSnapshot<TInput> | undefined }`
- Events `submitted(submission: FormSubmission<TOutput, TResult>)`, `error(error: SubmitError)`

### [Form](src/components/core/Form.vue)

- Props (`FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>`) `schema: RawSchema<I, O>`, `fields: F & FormFields<I, K, C, F>`, `sections?: readonly FormSection[]`, `labels?: LabelDictionary`, `validators?: readonly FormValidatorDescriptor<I, O, C>[]`, `modelValue?: FormDraft<TInput> | undefined`, `initialData?: FormDraft<TInput>`, `load?: (context: RecordLoadContext) => MaybePromise<FormDraft<TInput> | undefined>`, `id?: RecordIdentity`, `resource?: string`, `namespace?: QueryNamespace`, `searchParameters?: Record<string, unknown>`, `context?: TContext`, `normalizeError?: (error: unknown) => SubmitError`, `disabled?: boolean`, `submitLabel?: string`, `submittingLabel?: string`, `beforeSubmit?: BeforeSubmit<TInput, TOutput>`, `original?: object`, `submit: FormSubmit<TOutput, TResult, TContext>`, `submit?: never`, `modelValue: FormDraft<TInput> | undefined`
- Slots `input:${Key}: FormInputSlotProps<I, Key> { value, draft, field, setValue, setError, error, controlBindings, touched, disabled, validating, formValidating }`, `loading`, `load-error: { readonly error: SubmitError; readonly refresh: () => Promise<void> }`, `actions: FormActionSlotProps<I, O, R, C> { submit, reset, refresh, submitting, submitPending, postWriteError, validating, dirty, inputPending }`
- Events `update:modelValue(value: FormDraftSnapshot<TInput>)`, `submitted(submission: FormSubmission<TOutput, TResult>)`, `error(error: SubmitError)`, `reset()`

### [DialogForm](src/components/composites/DialogForm.vue)

- Props (`DialogFormProps<TInput, TOutput, TResult, TKeys, TContext, TFields> & { 'onUpdate:modelValue'?: (value: FormDraftSnapshot<TInput>) => void }`) `schema: RawSchema<I, O>`, `fields: F & FormFields<I, K, C, F>`, `sections?: readonly FormSection[]`, `labels?: LabelDictionary`, `validators?: readonly FormValidatorDescriptor<I, O, C>[]`, `modelValue?: FormDraft<TInput> | undefined`, `initialData?: FormDraft<TInput>`, `load?: (context: RecordLoadContext) => MaybePromise<FormDraft<TInput> | undefined>`, `id?: RecordIdentity`, `resource?: string`, `namespace?: QueryNamespace`, `searchParameters?: Record<string, unknown>`, `context?: TContext`, `normalizeError?: (error: unknown) => SubmitError`, `disabled?: boolean`, `submitLabel?: string`, `submittingLabel?: string`, `beforeSubmit?: BeforeSubmit<TInput, TOutput>`, `original?: object`, `submit: FormSubmit<TOutput, TResult, TContext>`, `submit?: never`, `modelValue: FormDraft<TInput> | undefined`, `open?: boolean`, `title?: string`, `description?: string`, `closeOnSubmitted?: boolean`, `beforeClose?: (context: DialogFormCloseContext) => MaybePromise<boolean>`, `cancelLabel?: string`, `v-model:open: boolean`
- Slots `input:${Key}: FormInputSlotProps<I, Key> { value, draft, field, setValue, setError, error, controlBindings, touched, disabled, validating, formValidating }`, `loading`, `load-error: { readonly error: SubmitError; readonly refresh: () => Promise<void> }`, `[dynamic]: { readonly requestClose: RequestClose }`, `trigger: { readonly setOpen: (value: boolean) => void; readonly disabled: boolean }`, `actions: Omit<FormActionSlotProps<TInput, TOutput, TResult, TContext>, 'submit'> & { submit: (options?: FormSubmitOptions<TInput, TOutput, TResult, TContext>) => Promise<void> | undefined requestClose: RequestClose }`, `title: { requestClose }`, `description: { requestClose }`, `header: { requestClose }`, `footer: { requestClose }`
- Events `update:modelValue(value: FormDraftSnapshot<TInput>)`, `submitted(submission: FormSubmission<TOutput, TResult>)`, `error(error: SubmitError)`, `reset()`, `open()`, `close()`

### [TableInput](src/components/composites/form-inputs/TableInput.vue)

- Props (`TableInputCoreProps<TInput, TRow, TContext>`) `mode?: 'dialog'`, `fields?: never`, `createRow?: never`, `addLabel?: string`, `table: TableInputTable<TRow, TContext>`, `disabled?: boolean`, `field?: string`, `label?: string`, `helperMessage?: string`, `error?: string`, `required?: boolean`, `context?: TContext`, `form?: never`, `toDraft?: never`, `reorderable?: false`, `rowKey?: never`, `form: TableInputForm<TInput, TRow, TContext>`, `toDraft: (row: TRow) => FormDraft<TInput>`, `reorderable: true`, `rowKey: NonNullable<TableProps<TRow>['rowKey']>`, `rowKey?: TableProps<TRow>['rowKey']`, `reorderable?: boolean`, `mode: 'inline'`, `fields: InlineArrayFields<TRow> | ((row: TRow, index: number) => InlineArrayFields<TRow>)`, `createRow: () => TRow`, `table?: never`, `v-model: TRow[]`
- Slots `cell:{key}: { row, index, value, touch, setError, setRow, setValue, error, disabled, id }`, `create-button: { controlBindings }`, `table: { data }`
- Events `validation:touch()`

### [DateInput](src/components/inputs/DateInput.vue)

- Props `placeholder?: string`, `locale?: string`, `inline?: boolean`, `withTimePicker?: boolean`, `defaultToCurrent?: boolean`, `minDate?: Date`, `teleport?: DatepickerTeleportTarget`, `field?: string`, `label?: string`, `helperMessage?: string`, `disabled?: boolean`, `error?: string`, `required?: boolean`, `v-model: string | null | undefined`
- Slots None
- Events `validation:touch()`, `validation:error(message: string | undefined)`

### [DateRangeInput](src/components/inputs/DateRangeInput.vue)

- Props `placeholder?: string`, `locale?: string`, `unit?: 'arbitrary' | 'week'`, `inline?: boolean`, `teleport?: DatepickerTeleportTarget`, `field?: string`, `label?: string`, `helperMessage?: string`, `disabled?: boolean`, `error?: string`, `required?: boolean`, `v-model: string[]`
- Slots None
- Events `validation:touch()`, `validation:error(message: string | undefined)`

### [SelectInput](src/components/inputs/SelectInput.vue)

- Props `placeholder?: string`, `data?: readonly Option[]`, `load?: OptionLoad<Option>`, `source?: OptionReadSource<Option>`, `resource?: string`, `namespace?: QueryNamespace`, `searchParameters?: Record<string, unknown>`, `defaultToFirst?: boolean`, `pick?: string`, `view?: string`, `multi?: boolean`, `searchable?: boolean`, `asWhole?: boolean`, `transform?: Record<string, string>`, `onSelect?: (selection: Option | Option[] | null) => void`, `clearable?: boolean`, `field?: string`, `label?: string`, `helperMessage?: string`, `disabled?: boolean`, `error?: string`, `required?: boolean`, `v-model: SelectModelValue`
- Slots None
- Events `validation:touch()`

### [DrawingCanvas](src/components/inputs/DrawingCanvas.vue)

- Props (`DrawingCanvasProps<TMode>`) `mode?: TMode`, `maxSize?: number`, `transform?: FileTransform`, `destination?: TMode extends 'file' ? never : string`, `upload?: TMode extends 'file' ? never : UploadOperation<AssetValue>`, `disabled?: boolean`, `error?: string`, `field?: string`, `label?: string`, `helperMessage?: string`, `required?: boolean`, `width?: number`, `height?: number`, `v-model: FileInputModelValue<TMode, false>`
- Slots None
- Events `validation:touch()`, `validation:error(message: string | undefined)`

## Built-in form renderers (`defineForm`)

| Form renderer | Component | Unique props | Source |
|---|---|---|---|
| `text` | `TextInput` | `v-model`, `name`, `readonly`, `placeholder`, `prefix`, `suffix`, `icon`, `type`, `constraint`, `field`, `label`, `helperMessage`, `disabled`, `error`, `required` | `packages/loom/src/components/inputs/TextInput.vue` |
| `textarea` | `TextareaInput` | `v-model`, `constraint`, `placeholder`, `rows`, `...commonProps` | `packages/loom/src/components/inputs/TextareaInput.vue` |
| `password` | `PasswordInput` | `v-model`, `name`, `readonly`, `placeholder`, `prefix`, `suffix`, `icon`, `field`, `label`, `helperMessage`, `disabled`, `error`, `required`, `constraint`, `inputClass` | `packages/loom/src/components/inputs/PasswordInput.vue` |
| `number` | `NumberInput` | `v-model`, `suffix`, `prefix`, `icon`, `placeholder`, `defaultValue`, `locale`, `currency`, `...commonProps` | `packages/loom/src/components/inputs/NumberInput.vue` |
| `select` | `SelectInput` | `v-model`, `placeholder`, `data`, `load`, `source`, `resource`, `namespace`, `searchParameters`, `defaultToFirst`, `pick`, `view`, `multi`, `searchable`, `asWhole`, `transform`, `onSelect`, `clearable`, `...commonProps` | `packages/loom/src/components/inputs/SelectInput.vue` |
| `radio` | `RadioGroupInput` | `v-model`, `data`, `load`, `source`, `resource`, `namespace`, `view`, `pick`, `variant`, `direction`, `defaultValue`, `searchParameters`, `...commonProps` | `packages/loom/src/components/inputs/RadioGroupInput.vue` |
| `date` | `DateInput` | `v-model`, `placeholder`, `locale`, `inline`, `withTimePicker`, `defaultToCurrent`, `minDate`, `teleport`, `...commonProps` | `packages/loom/src/components/inputs/DateInput.vue` |
| `daterange` | `DateRangeInput` | `v-model`, `placeholder`, `locale`, `unit`, `inline`, `teleport`, `...commonProps` | `packages/loom/src/components/inputs/DateRangeInput.vue` |
| `time` | `TimeInput` | `v-model`, `placeholder`, `locale`, `defaultToCurrent`, `teleport`, `...commonProps` | `packages/loom/src/components/inputs/TimeInput.vue` |
| `checkbox` | `CheckboxInput` | `v-model`, `onToggle`, `onActive`, `onDeactive`, `description`, `checked`, `static`, `...commonProps` | `packages/loom/src/components/inputs/CheckboxInput.vue` |
| `checkbox-group` | `CheckboxGroupInput` | `v-model`, `pick`, `view`, `searchParameters`, `data`, `load`, `source`, `resource`, `namespace`, `uniqueIDAs`, `...commonProps` | `packages/loom/src/components/inputs/CheckboxGroupInput.vue` |
| `switch` | `SwitchInput` | `v-model`, `onToggle`, `onActive`, `onDeactive`, `label`, `description`, `disabled`, `field`, `helperMessage`, `error`, `required` | `packages/loom/src/components/inputs/SwitchInput.vue` |
| `file` | `FileInput` | `v-model`, `mode`, `accept`, `maxSize`, `multi`, `limit`, `transform`, `destination`, `upload`, `disabled`, `error`, `field`, `label`, `helperMessage`, `required` | `packages/loom/src/components/inputs/FileInput.vue` |
| `image` | `ImageInput` | `v-model`, `mode`, `accept`, `maxSize`, `multi`, `limit`, `transform`, `destination`, `upload`, `disabled`, `error`, `field`, `label`, `helperMessage`, `required`, `disableInformation`, `additionalInfo` | `packages/loom/src/components/inputs/ImageInput.vue` |
| `tag` | `TagInput` | `v-model`, `prefix`, `suffix`, `icon`, `placeholder`, `constraint`, `separator`, `validator`, `...commonProps` | `packages/loom/src/components/inputs/TagInput.vue` |
| `lookup` | `LookupInput` | `v-model`, `table`, `context`, `loadDetail`, `searchParameters`, `namespace`, `view`, `multi`, `pick`, `placeholder`, `field`, `label`, `helperMessage`, `error`, `disabled`, `required`, `data`, `load`, `source` | `packages/loom/src/components/composites/form-inputs/LookupInput.vue` |
| `table` | `TableInput` | `v-model`, `mode`, `fields`, `createRow`, `addLabel`, `table`, `disabled`, `field`, `label`, `helperMessage`, `error`, `required`, `context`, `form`, `toDraft`, `reorderable`, `rowKey` | `packages/loom/src/components/composites/form-inputs/TableInput.vue` |
| `separator` | `FormSeparator` | `label` | `packages/loom/src/components/composites/form-inputs/FormSeparator.vue` |

## Opt-in inputs

Import components from their subpath. To use their renderer keys in `defineForm`, add the renderer map to `FrameworkPlugin` under `renderers.form`.

### `@southneuhof/loom/inputs/rich-text`

Register `richTextRenderer` for `rich-text`.

| Component | Models and props | Slots | Source |
|---|---|---|---|
| `RichTextInput` | `v-model`, `height`, `...commonProps` | - | `packages/loom/src/components/inputs/RichTextInput.vue` |

### `@southneuhof/loom/inputs/location`

Register `locationRenderers` for `location`, `multi-location`.

| Component | Models and props | Slots | Source |
|---|---|---|---|
| `LocationInput` | `v-model`, `mapProvider`, `operations`, `...commonProps` | - | `packages/loom/src/components/composites/form-inputs/LocationInput.vue` |
| `MultiLocationInput` | `v-model`, `mapProvider`, `operations`, `addLabel`, `emptyLabel`, `...commonProps` | - | `packages/loom/src/components/composites/form-inputs/MultiLocationInput.vue` |

### `@southneuhof/loom/inputs/calendar-period`

Register `calendarPeriodRenderers` for `month`, `year`.

| Component | Models and props | Slots | Source |
|---|---|---|---|
| `MonthInput` | `v-model`, `locale`, `inline`, `defaultToCurrent`, `placeholder`, `minDate`, `teleport`, `...commonProps` | - | `packages/loom/src/components/inputs/MonthInput.vue` |
| `YearInput` | `v-model`, `placeholder`, `locale`, `inline`, `defaultToCurrent`, `teleport`, `...commonProps` | - | `packages/loom/src/components/inputs/YearInput.vue` |

### `@southneuhof/loom/inputs/media`

Register `mediaRenderers` for `color`, `canvas`, `icon-select`.

| Component | Models and props | Slots | Source |
|---|---|---|---|
| `ColorInput` | `v-model`, `presetColors`, `placeholder`, `...commonProps` | - | `packages/loom/src/components/inputs/ColorInput.vue` |
| `DrawingCanvas` | `v-model`, `mode`, `maxSize`, `transform`, `destination`, `upload`, `disabled`, `error`, `field`, `label`, `helperMessage`, `required`, `width`, `height` | - | `packages/loom/src/components/inputs/DrawingCanvas.vue` |
| `IconSelectInput` | `v-model`, `...commonProps` | - | `packages/loom/src/components/inputs/IconSelectInput.vue` |
| `CameraInput` | `v-model`, `mode`, `maxSize`, `transform`, `destination`, `upload`, `disabled`, `error`, `field`, `label`, `helperMessage`, `required` | - | `packages/loom/src/components/inputs/CameraInput.vue` |

## File manager (`@southneuhof/loom/file-manager`)

Install `FileManagerPlugin` after `FrameworkPlugin` with `root`, `operations`, `values`. The picker lists folders through `operations.list` and converts a file to its canonical asset value through `values.toModel` when an input selects it.

| Component | Models and props | Slots | Source |
|---|---|---|---|
| `AssetPicker` | `accept` | - | `packages/loom/src/file-manager/AssetPicker.vue` |

## App display renderers and formatters

| Display renderer | Extra props | Source |
|---|---|---|
| `chip` | `options` | `apps/web/src/framework/display/renderers.ts` |
| `image` | - | `apps/web/src/framework/display/renderers.ts` |
| `file` | - | `apps/web/src/framework/display/renderers.ts` |
| `array-clauses` | - | `apps/web/src/framework/display/renderers.ts` |

- Default parser formatters (`@southneuhof/utilities/parse`, configured in `apps/web/src/main.ts`): `number`, `largeNumber`, `currency`, `month`, `date`, `time`, `datetime`, `hour`, `delta`
- Plain multi-line strings in `Detail` and `Table` preserve newlines automatically via `DisplayValue.vue` (`whitespace-pre-line`).

## Core factories, composables, and utilities (`@southneuhof/loom`)

| Export | Signature | Source |
|---|---|---|
| `defineForm` | `defineForm<TSchema, TFields, TSubmit>(definition: FormArgument<TSchema, TFields> & { submit: TSubmit })` | `packages/loom/src/forms/defineForm.ts` |
| `defineTable` | `defineTable<TSchema, TColumns>(definition: { labels, schema, columns })` | `packages/loom/src/tables/defineTable.ts` |
| `defineDetail` | `defineDetail<TSchema, TFields>(definition: { labels, sections, schema, fields })` | `packages/loom/src/details/defineDetail.ts` |
| `defineResource` | `defineResource(definition)` | `packages/loom/src/resources/defineResource.ts` |
| `useCollection` | `useCollection<TRecord, TQuery>(sourceGetter: () => CollectionSourceOptions<TRecord, TQuery>, options?: UseCollectionOptions)` | `packages/loom/src/components/core/useCollection.ts` |
| `useRecord` | `useRecord<TRecord, TContext?>(sourceGetter: () => DetailProps<TRecord, TContext>)` | `packages/loom/src/components/core/useRecord.ts` |
| `useLoader` | `useLoader<TContext, TResult>(options: LoaderOptions<TContext, TResult>)` | `packages/loom/src/query/loader.ts` |
| `useNamespacedQuery` | `useNamespacedQuery(options: NamespacedQueryOptions)` | `packages/loom/src/query/namespace.ts` |

- Declare form fields, table columns, and detail fields in TypeScript. Loom checks registered renderers and formatters when a surface resolves.
- Omit `submit` from `defineForm` for a controlled draft or a ListView filter. Form forwards native form attributes.
- In `defineTable` and `defineDetail`, put display titles in top-level `labels`. Use entry `label` for an override. Table columns accept `sortable` and `read`. When a column sets `cell`, put `read` and `format` inside `cell`.
- Each module in `apps/web/src/manifest/navigation.ts` declares `kind`, `name`, `title`, `icon`, `description`, and `routes` for `VisibleNavigationModule`. Append new modules after the existing entries.

## Resource custom commands and exports

- Create one runtime with `createResourceRuntime({ adapters, queryClient })` and pass it to `FrameworkPlugin`. Pass the resource to the View and call `useResource(resource)` for page commands.
- Pass the route definitions to `createResourceRouteAccess(resources)` before navigation. Each definition supplies its own `routeAccess` metadata.
- In `defineResource`, declare writes as command objects (`{ permission, run }`) and read sources as objects (`{ key, load }`) in `actions`.
- Command options `visible`, `run`, `invalidates`, `permission`, `route`, `routePermission`. Use the bound command at `useResource(resource).commands.name`.
- A routed command with a permission callback must declare `routePermission` for route entry.
- Bound command members `can`, `run`, `route`, `withContext`. Call `withContext({ record })` for record access checks. Pass the same operation arguments to `can(...args)` and `run(...args)`. `run` checks access and invalidates queries after success.
- Set `exports.list.downloads` for custom downloads in the list export menu. Type `downloads?: readonly ExportDownloadOption<TQuery>[]`. Each entry has `label: string`, `run(context: { query: TQuery; signal: AbortSignal }): MaybePromise<void>`.

## Resource and web transport helpers

- `@southneuhof/loom` resource API: `defineResource(definition)`, `createResourceRouteAccess(resources)`, `useResource(source)`, `createResourceRuntime(options?)`, `useResourceRuntime()`
  - `defineResource` keys: `key`, `identity`, `fields`, `list`, `detail`, `create`, `update`, `delete`, `actions`, `exports`
  - `create` / `update` / `delete` write options include: `permission`, `route`, `visible`, `backTo`, `defaultTo`, `successMessage`, `invalidates`
  - `update` options: `schema`, `fields`, `labels`, `sections`, `validators`, `context`, `initialData`, `disabled`, `submitLabel`, `submittingLabel`, `visible`, `permission`, `route`, `title`, `description`, `backTo`, `defaultTo`, `successMessage`, `invalidates`, `load`, `toDraft`, `submit`. Load a record by ID, then use `toDraft` when the form input shape differs.
