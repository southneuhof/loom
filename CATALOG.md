# Loom and web framework catalog

Generated from source by `node scripts/generate-framework-catalog.mjs`. Do not edit by hand.

## Views and core components

| Component | Models and props | Slots | Source |
|---|---|---|---|
| `ListView` | `title`, `description`, `actionLabels`, `filters`, `filterControls`, `bodyVariant`, `exportAccess`, `export`, `table`, `createRoute`, `detailRoute`, `updateRoute`, `can`, `deleteRecord`, `recordIdentity` | `row-actions-view`, `row-actions-edit`, `row-actions-delete`, `row-actions`, `header`, `column-dialog`, `export-action`, `toolbar`, `resource-action`, `create-action`, `filters`, `context`, `body`, `collection`, `[dynamic]`, `footer` | `packages/loom/src/components/views/ListView.vue` |
| `DetailView` | `detail`, `exportAccess`, `export`, `title`, `description`, `actionLabels`, `backTo`, `updateRoute`, `can`, `deleteRecord`, `recordIdentity`, `afterDeleteTo` | `header`, `title`, `description`, `export-action`, `edit-action`, `delete-action`, `controls`, `loading`, `error`, `empty`, `read-error`, `body`, `[dynamic]` | `packages/loom/src/components/views/DetailView.vue` |
| `FormView` | `form`, `title`, `description`, `backTo`, `defaultTo`, `completion`, `afterSubmit`, `successMessage` | `header`, `controls`, `saved`, `loading`, `load-error`, `body`, `[dynamic]`, `actions`, `footer` | `packages/loom/src/components/views/FormView.vue` |
| `PageHeader` | `title`, `description`, `backTo`, `backLabel` | `header`, `title`, `description`, `toolbar`, `controls`, `subbar` | `packages/loom/src/components/views/PageHeader.vue` |
| `Table` | `meta`, `searchParameters`, `resource`, `namespace`, `query`, `querySchema`, `pagination`, `pageSizeOptions`, `defaultPageSize`, `reorderable`, `schema`, `columns`, `labels`, `context`, `density`, `sourceGuard`, `minColumnWidth`, `maxColumnWidth`, `visibleColumns`, `columnSizing`, `rowKey`, `data`, `load` | `collection`, `[dynamic]` | `packages/loom/src/components/core/Table.vue` |
| `TreeTable` | `meta`, `searchParameters`, `resource`, `namespace`, `query`, `querySchema`, `pagination`, `pageSizeOptions`, `defaultPageSize`, `schema`, `columns`, `labels`, `context`, `density`, `sourceGuard`, `minColumnWidth`, `maxColumnWidth`, `visibleColumns`, `columnSizing`, `data`, `load`, `rowKey`, `children`, `treeColumn`, `expandedKeys`, `defaultExpandedKeys` | `collection`, `[dynamic]` | `packages/loom/src/components/core/TreeTable.vue` |
| `Detail` | `schema`, `fields`, `sections`, `labels`, `context`, `sourceGuard`, `recordIdentity`, `id`, `searchParameters`, `resource`, `namespace`, `data`, `load` | `loading`, `error`, `empty`, `read-error`, `[dynamic]` | `packages/loom/src/components/core/Detail.vue` |
| `Form` | `schema`, `fields`, `sections`, `labels`, `validators`, `modelValue`, `initialData`, `load`, `id`, `resource`, `namespace`, `searchParameters`, `context`, `normalizeError`, `completeOnSubmit`, `disabled`, `submitLabel`, `submittingLabel`, `submit`, `name`, `target` | `[dynamic]` | `packages/loom/src/components/core/Form.vue` |

## Material 3 UI controls

Import these controls from `@southneuhof/loom-m3-vue`. Common props such as `as`, `asChild`, and `class` are omitted along with routine DOM attributes.

| Component | Models and props | Slots | Events |
|---|---|---|---|
| `Button` | `v-model:selected`, `href`, `disabled`, `type`, `toggle`, `variant`, `size`, `tone`, `shape` | `default`, `leading`, `trailing` | - |
| `IconButton` | `v-model:selected`, `href`, `disabled`, `type`, `toggle`, `variant`, `size`, `tone`, `width`, `shape`, `ariaLabel` | `selected`, `default` | - |
| `ButtonGroup`, `ButtonGroupItem` | `ButtonGroup` (`v-model`)<br>`ButtonGroupItem` (`value`, `disabled`) | `default` | - |
| `Fab` | `href`, `disabled`, `type`, `size`, `color`, `extended`, `lowered`, `ariaLabel` | `icon`, `default` | - |
| `FabMenu`, `FabMenuItem` | `FabMenu` (`v-model:open`, `color`, `ariaLabel`, `closeAriaLabel`)<br>`FabMenuItem` (`disabled`) | `FabMenu` (`icon`, `close-icon`, `default`)<br>`FabMenuItem` (`icon`, `default`) | `FabMenuItem` (`@select`) |
| `Card` | `variant`, `interactive`, `href`, `disabled` | `default`, `header`, `footer` | - |
| `Divider` | `orientation`, `inset`, `decorative` | `default` | - |
| `Badge` | `count`, `max`, `label`, `showZero`, `dot` | `default` | - |
| `Skeleton` | `shape` | - | - |
| `ListItem` | `lines`, `variant`, `interactive`, `selected`, `href`, `disabled` | `default`, `leading`, `overline`, `supporting`, `trailing` | - |
| `TextField` | `v-model`, `variant`, `label`, `placeholder`, `supportingText`, `errorText`, `error`, `prefix`, `suffix`, `maxLength`, `showCounter`, `type`, `disabled`, `readonly`, `required`, `id`, `name`, `inputClass` | `leading`, `trailing` | - |
| `Textarea` | `v-model`, `variant`, `label`, `placeholder`, `supportingText`, `errorText`, `error`, `maxLength`, `showCounter`, `rows`, `autoResize`, `disabled`, `readonly`, `required`, `id`, `name`, `inputClass` | `trailing` | - |
| `SearchBar` | `v-model`, `placeholder`, `clearable`, `disabled`, `ariaLabel` | `leading`, `clear-icon`, `trailing` | `@submit`, `@clear` |
| `Checkbox` | `v-model`, `disabled`, `error`, `required`, `name`, `value`, `id`, `label` | `default`, `indicator` | - |
| `RadioGroup`, `RadioGroupItem` | `RadioGroup` (`v-model`, `orientation`, `disabled`, `name`, `required`, `defaultValue`)<br>`RadioGroupItem` (`value`, `disabled`, `error`, `id`, `label`) | `default` | - |
| `Switch` | `v-model`, `disabled`, `required`, `name`, `value`, `id`, `label`, `showIcons` | `default`, `thumb-on-icon`, `thumb-off-icon` | - |
| `Chip`, `ChipGroup` | `Chip` (`v-model:selected`, `variant`, `elevated`, `value`, `removable`, `disabled`)<br>`ChipGroup` (`v-model`, `selection`, `disabled`) | `Chip` (`selected-icon`, `leading`, `default`, `trailing`, `remove-icon`)<br>`ChipGroup` (`default`) | `Chip` (`@remove`) |
| `Slider` | `v-model`, `min`, `max`, `step`, `disabled`, `showStops`, `showValueIndicator`, `orientation`, `size`, `centered`, `ariaLabel` | `inset-icon` | - |
| `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` | `Tabs` (`v-model`, `variant`, `defaultValue`, `orientation`, `activationMode`, `unmountOnHide`)<br>`TabsList` (`loop`, `scrollable`)<br>`TabsTrigger` (`value`, `disabled`)<br>`TabsContent` (`value`, `forceMount`) | `Tabs`, `TabsList`, `TabsContent` (`default`)<br>`TabsTrigger` (`icon`, `default`) | - |
| `Accordion`, `AccordionItem`, `AccordionTrigger`, `AccordionContent` | `Accordion` (`v-model`, `type`, `collapsible`, `disabled`, `defaultValue`, `orientation`, `unmountOnHide`)<br>`AccordionItem` (`value`, `disabled`, `unmountOnHide`)<br>`AccordionContent` (`forceMount`) | `Accordion`, `AccordionItem`, `AccordionContent` (`default`)<br>`AccordionTrigger` (`leading`, `default`, `icon`) | `AccordionContent` (`@contentFound`) |
| `Toolbar`, `ToolbarButton` | `Toolbar` (`variant`, `color`, `orientation`, `loop`)<br>`ToolbarButton` (`disabled`) | `Toolbar` (`default`, `action`)<br>`ToolbarButton` (`default`) | - |
| `NavigationRail`, `NavigationRailItem` | `NavigationRail` (`v-model:expanded`, `align`, `modal`, `ariaLabel`)<br>`NavigationRailItem` (`active`, `disabled`) | `NavigationRail` (`default`, `trigger`, `header`, `footer`)<br>`NavigationRailItem` (`default`, `active-icon`, `icon`, `badge`) | - |
| `NavigationBar`, `NavigationBarItem` | `NavigationBar` (`itemLayout`, `ariaLabel`)<br>`NavigationBarItem` (`active`, `disabled`) | `NavigationBar` (`default`)<br>`NavigationBarItem` (`default`, `active-icon`, `icon`, `badge`) | - |
| `LoadingIndicator` | `contained`, `size`, `label` | - | - |
| `LinearProgress`, `CircularProgress` | `LinearProgress` (`modelValue`, `max`, `wavy`, `ariaLabel`)<br>`CircularProgress` (`modelValue`, `max`, `size`, `strokeWidth`, `wavy`, `ariaLabel`) | - | - |
| `Snackbar` | `v-model:open`, `message`, `actionLabel`, `closable`, `duration` | `default`, `action`, `close-icon` | `@action`, `@close` |
| `Dialog`, `DialogTrigger`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `DialogClose` | `Dialog` (`v-model:open`, `defaultOpen`, `modal`)<br>`DialogTrigger` (`disabled`)<br>`DialogContent` (`preserveOutsideInteraction`, `autoFocusOnOpen`, `restoreFocusOnClose`, `closeOnOutsideClick`, `closeOnEscape`, `variant`, `teleport`, `showClose`)<br>`DialogClose` (`ariaLabel`) | `Dialog`, `DialogTrigger`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `DialogClose` (`default`)<br>`DialogContent` (`icon`, `default`, `close-icon`) | - |
| `Sheet`, `SheetTrigger`, `SheetContent`, `SheetHeader`, `SheetTitle`, `SheetDescription`, `SheetFooter`, `SheetClose` | `Sheet` (`v-model:open`, `defaultOpen`, `modal`)<br>`SheetTrigger` (`disabled`)<br>`SheetContent` (`preserveOutsideInteraction`, `autoFocusOnOpen`, `restoreFocusOnClose`, `closeOnOutsideClick`, `closeOnEscape`, `side`, `showDragHandle`, `showClose`)<br>`SheetClose` (`ariaLabel`) | `Sheet`, `SheetTrigger`, `SheetHeader`, `SheetTitle`, `SheetDescription`, `SheetFooter`, `SheetClose` (`default`)<br>`SheetContent` (`default`, `close-icon`) | - |
| `Menu`, `MenuSub`, `MenuTrigger`, `MenuContent`, `MenuItem`, `MenuCheckboxItem`, `MenuRadioGroup`, `MenuRadioItem`, `MenuLabel`, `MenuSeparator`, `MenuGroup`, `MenuSubTrigger`, `MenuSubContent` | `Menu` (`v-model:open`, `defaultOpen`, `modal`)<br>`MenuSub` (`v-model:open`, `defaultOpen`)<br>`MenuTrigger`, `MenuSubTrigger` (`disabled`)<br>`MenuContent` (`side`, `align`, `sideOffset`, `alignOffset`, `collisionPadding`, `arrowPadding`, `forceMount`, `anchor`, `preserveOutsideInteraction`, `autoFocusOnOpen`, `restoreFocusOnClose`, `layout`, `vibrant`, `loop`, `matchWidth`)<br>`MenuItem` (`disabled`, `textValue`)<br>`MenuCheckboxItem` (`v-model`, `disabled`, `textValue`)<br>`MenuRadioGroup` (`v-model`)<br>`MenuRadioItem` (`disabled`, `textValue`, `value`)<br>`MenuSubContent` (`side`, `align`, `sideOffset`, `alignOffset`, `collisionPadding`, `arrowPadding`, `forceMount`, `anchor`, `preserveOutsideInteraction`, `autoFocusOnOpen`, `restoreFocusOnClose`, `layout`, `vibrant`, `loop`) | `Menu`, `MenuSub`, `MenuTrigger`, `MenuContent`, `MenuRadioGroup`, `MenuLabel`, `MenuGroup`, `MenuSubContent` (`default`)<br>`MenuItem` (`default`, `leading`, `trailing`)<br>`MenuCheckboxItem`, `MenuRadioItem` (`default`, `leading`, `trailing`, `indicator`)<br>`MenuSubTrigger` (`default`, `leading`, `trailing`, `trailing-icon`) | `MenuItem`, `MenuCheckboxItem`, `MenuRadioItem` (`@select`) |
| `ContextMenu`, `ContextMenuTrigger`, `ContextMenuContent`, `ContextMenuItem`, `ContextMenuCheckboxItem`, `ContextMenuRadioGroup`, `ContextMenuRadioItem`, `ContextMenuLabel`, `ContextMenuSeparator`, `ContextMenuGroup`, `ContextMenuSubTrigger`, `ContextMenuSubContent`, `ContextMenuSub` | `ContextMenu` (`v-model:open`, `defaultOpen`, `modal`, `pressOpenDelay`)<br>`ContextMenuTrigger`, `ContextMenuSubTrigger` (`disabled`)<br>`ContextMenuContent`, `ContextMenuSubContent` (`side`, `align`, `sideOffset`, `alignOffset`, `collisionPadding`, `arrowPadding`, `forceMount`, `anchor`, `preserveOutsideInteraction`, `autoFocusOnOpen`, `restoreFocusOnClose`, `layout`, `vibrant`, `loop`)<br>`ContextMenuItem` (`disabled`, `textValue`)<br>`ContextMenuCheckboxItem` (`v-model`, `disabled`, `textValue`)<br>`ContextMenuRadioGroup` (`v-model`)<br>`ContextMenuRadioItem` (`disabled`, `textValue`, `value`)<br>`ContextMenuSub` (`v-model:open`, `defaultOpen`) | `ContextMenu`, `ContextMenuTrigger`, `ContextMenuContent`, `ContextMenuRadioGroup`, `ContextMenuLabel`, `ContextMenuGroup`, `ContextMenuSubContent`, `ContextMenuSub` (`default`)<br>`ContextMenuItem` (`default`, `leading`, `trailing`)<br>`ContextMenuCheckboxItem`, `ContextMenuRadioItem` (`default`, `leading`, `trailing`, `indicator`)<br>`ContextMenuSubTrigger` (`default`, `leading`, `trailing`, `trailing-icon`) | `ContextMenuItem`, `ContextMenuCheckboxItem`, `ContextMenuRadioItem` (`@select`) |
| `SplitButton`, `SplitButtonMenuItem` | `SplitButton` (`v-model:open`, `variant`, `size`, `tone`, `disabled`, `href`, `type`, `menuAriaLabel`, `menuEnabled`, `menuLayout`, `menuVibrant`, `align`, `sideOffset`)<br>`SplitButtonMenuItem` (`disabled`, `textValue`) | `SplitButton` (`primary`, `leading`, `default`, `trailing`, `trailing-icon`, `menu`)<br>`SplitButtonMenuItem` (`leading`, `default`, `trailing`) | `SplitButtonMenuItem` (`@select`) |
| `Popover`, `PopoverTrigger`, `PopoverAnchor`, `PopoverContent`, `PopoverClose` | `Popover` (`v-model:open`, `defaultOpen`, `modal`)<br>`PopoverTrigger` (`disabled`)<br>`PopoverAnchor` (`reference`)<br>`PopoverContent` (`side`, `align`, `sideOffset`, `alignOffset`, `collisionPadding`, `arrowPadding`, `forceMount`, `anchor`, `preserveOutsideInteraction`, `autoFocusOnOpen`, `restoreFocusOnClose`, `matchWidth`, `vibrant`, `teleport`) | `default` | - |
| `TooltipProvider`, `Tooltip`, `TooltipTrigger`, `TooltipContent` | `TooltipProvider` (`delayDuration`, `skipDelayDuration`, `disableHoverableContent`, `disableClosingTrigger`, `disabled`, `ignoreNonKeyboardFocus`, `content`)<br>`Tooltip` (`v-model:open`, `defaultOpen`, `delayDuration`, `disableHoverableContent`, `disableClosingTrigger`, `disabled`, `ignoreNonKeyboardFocus`)<br>`TooltipTrigger` (`reference`)<br>`TooltipContent` (`variant`, `side`, `align`, `sideOffset`, `alignOffset`, `collisionPadding`, `arrowPadding`, `ariaLabel`) | `TooltipProvider`, `Tooltip`, `TooltipTrigger` (`default`)<br>`TooltipContent` (`title`, `default`, `actions`) | - |
| `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`, `SelectGroup`, `SelectLabel`, `SelectSeparator` | `Select` (`v-model`, `v-model:open`, `defaultValue`, `multiple`, `disabled`, `name`, `required`)<br>`SelectTrigger` (`variant`, `label`, `placeholder`, `supportingText`, `errorText`, `error`, `disabled`)<br>`SelectValue` (`placeholder`)<br>`SelectContent` (`side`, `align`, `sideOffset`, `alignOffset`, `collisionPadding`, `arrowPadding`, `forceMount`, `anchor`, `layout`, `vibrant`, `matchWidth`, `position`)<br>`SelectItem` (`value`, `disabled`, `textValue`) | `Select`, `SelectValue`, `SelectContent`, `SelectGroup`, `SelectLabel`, `SelectSeparator` (`default`)<br>`SelectTrigger` (`default`, `trailing-icon`)<br>`SelectItem` (`default`, `indicator`) | `SelectItem` (`@select`) |
| `Combobox`, `ComboboxAnchor`, `ComboboxInput`, `ComboboxTrigger`, `ComboboxCancel`, `ComboboxContent`, `ComboboxEmpty`, `ComboboxGroup`, `ComboboxItem`, `ComboboxItemIndicator`, `ComboboxLabel`, `ComboboxSeparator` | `Combobox` (`v-model`, `v-model:open`, `defaultValue`, `multiple`, `disabled`, `name`, `required`, `ignoreFilter`, `openOnFocus`, `openOnClick`, `resetSearchTermOnBlur`, `resetSearchTermOnSelect`, `resetModelValueOnClear`)<br>`ComboboxAnchor` (`variant`, `error`, `disabled`)<br>`ComboboxInput` (`v-model`, `autoFocus`, `ariaLabel`, `disabled`, `displayValue`)<br>`ComboboxTrigger`, `ComboboxCancel` (`disabled`)<br>`ComboboxContent` (`side`, `align`, `sideOffset`, `alignOffset`, `collisionPadding`, `arrowPadding`, `forceMount`, `anchor`, `layout`, `vibrant`, `matchWidth`)<br>`ComboboxItem` (`value`, `disabled`, `textValue`)<br>`ComboboxItemIndicator` (`forceMount`) | `Combobox`, `ComboboxAnchor`, `ComboboxInput`, `ComboboxContent`, `ComboboxEmpty`, `ComboboxGroup`, `ComboboxItemIndicator`, `ComboboxLabel`, `ComboboxSeparator` (`default`)<br>`ComboboxTrigger`, `ComboboxCancel` (`default`, `icon`)<br>`ComboboxItem` (`default`, `indicator`) | `ComboboxItem` (`@select`) |
| `DatePicker`, `DateRangePicker` | `DatePicker` (`v-model`, `mode`, `label`, `placeholder`, `minValue`, `maxValue`, `locale`, `disabled`, `error`, `supportingText`, `errorText`, `id`, `name`, `required`, `teleport`, `displayValue`, `confirmDocked`)<br>`DateRangePicker` (`v-model`, `mode`, `label`, `placeholder`, `minValue`, `maxValue`, `locale`, `disabled`, `error`, `supportingText`, `errorText`, `id`, `name`, `required`, `teleport`, `displayValue`, `confirmDocked`, `unit`) | `calendar-icon`, `prev-icon`, `next-icon` | `@invalid` |
| `TimePicker`, `TimePickerDialog` | `TimePicker` (`v-model`, `v-model:mode`, `locale`, `hourCycle`, `orientation`, `disabled`)<br>`TimePickerDialog` (`v-model`, `v-model:open`, `mode`, `label`, `hourCycle`, `locale`, `orientation`, `teleport`, `disabled`, `cancelLabel`, `confirmLabel`) | `TimePicker` (`actions`)<br>`TimePickerDialog` (`trigger`) | `TimePicker` (`@update:valid`)<br>`TimePickerDialog` (`@cancel`, `@confirm`) |
| `AppBar` | `variant`, `title`, `subtitle` | `title`, `subtitle`, `navigation`, `actions`, `search` | - |
| `Carousel`, `CarouselItem` | `Carousel` (`layout`, `ariaLabel`, `previousLabel`, `nextLabel`)<br>`CarouselItem` (`ariaLabel`) | `Carousel` (`default`)<br>`CarouselItem` (`default`, `label`) | - |
| `SearchView` | `v-model`, `v-model:open`, `variant`, `defaultOpen`, `placeholder`, `ariaLabel`, `clearable`, `disabled`, `triggerLabel`, `closeLabel` | `default`, `trigger`, `trailing`, `clear-icon` | `@submit`, `@clear` |

### M3 variant and enum types

- `ActionSize = "xs" | "sm" | "md" | "lg" | "xl"`
- `ActionShape = "round" | "square"`
- `ActionTone = "default" | "error"`
- `ButtonVariant = "elevated" | "filled" | "tonal" | "outlined" | "text"`
- `IconButtonVariant = "filled" | "tonal" | "outlined" | "standard"`
- `IconButtonWidth = "default" | "narrow" | "wide"`
- `SplitButtonVariant = "elevated" | "filled" | "tonal" | "outlined"`
- `ButtonGroupVariant = "standard" | "connected"`
- `SelectionMode = "single" | "multiple"`
- `ButtonGroupType = "single" | "multiple" | "none"`
- `ChipSelection = "single" | "multiple" | "none"`
- `FabSize = "sm" | "md" | "lg"`
- `FabMenuColor = "primary" | "secondary" | "tertiary"`
- `FabColor = "primary" | "secondary" | "tertiary" | "surface" | "solid-primary" | "solid-secondary" | "solid-tertiary"`
- `CardVariant = "elevated" | "filled" | "outlined"`
- `DividerInset = "none" | "start" | "end" | "both"`
- `SkeletonShape = "xs" | "sm" | "md" | "lg" | "xl" | "none" | "full"`
- `ListItemLines = 1 | 2 | 3`
- `DialogVariant = "basic" | "fullscreen"`
- `Side = "top" | "right" | "bottom" | "left"`
- `SheetSide = "right" | "bottom" | "left"`
- `Alignment = "start" | "end" | "center"`
- `Orientation = "horizontal" | "vertical"`
- `MenuLayout = "standard" | "grouped"`
- `TooltipVariant = "plain" | "rich"`
- `FieldVariant = "filled" | "outlined"`
- `ChipVariant = "assist" | "filter" | "input" | "suggestion"`
- `TabsVariant = "primary" | "secondary"`
- `ToolbarVariant = "docked" | "floating"`
- `ToolbarColor = "standard" | "vibrant"`
- `NavigationRailAlignment = "top" | "center"`
- `LoadingIndicatorSize = "sm" | "md" | "lg"`

## Base and composite components

Import `Icon` from `@southneuhof/loom`. Set `name` to a RemixIcon tag such as `filter`, `information`, `more-2`, `edit`, `delete-bin`, `eye`, `add`, `download`, or `arrow-right-up`. See [RemixIcon tags](src/components/base/remixicon-tags.ts).

Import `ViewTabs` from `@southneuhof/loom` for local view switches or routed navigation. Use Loom `StatusChip` for semantic display statuses.

| Component | Models and props | Slots | Source |
|---|---|---|---|
| `Alert` | `type`, `defaultIcon` | `default` | `packages/loom/src/components/base/Alert.vue` |
| `Icon` | `fill`, `size`, `name` | - | `packages/loom/src/components/base/Icon.vue` |
| `ImagePreview` | `imageURL`, `thumbnailURL`, `asset`, `isOpen`, `square`, `disableControls` | `actions`, `image-thumbnail`, `no-image`, `trigger`, `image-detail`, `image-description` | `packages/loom/src/components/base/ImagePreview.vue` |
| `ImagePreviewMulti` | `images`, `assets`, `isOpen`, `disableControls` | `actions`, `no-image` | `packages/loom/src/components/base/ImagePreviewMulti.vue` |
| `Loader` | `variant`, `size`, `contained`, `modelValue`, `max`, `label` | - | `packages/loom/src/components/base/Loader.vue` |
| `LoadingState` | `size`, `label` | - | `packages/loom/src/components/base/LoadingState.vue` |
| `Stars` | `value`, `outOf` | - | `packages/loom/src/components/base/Stars.vue` |
| `StatusChip` | `color`, `variant`, `interactive` | `default` | `packages/loom/src/components/base/StatusChip.vue` |
| `Timeline` | `data` | `node`, `header`, `content` | `packages/loom/src/components/base/Timeline.vue` |
| `Toast` | `type`, `defaultIcon` | `default` | `packages/loom/src/components/base/Toast.vue` |
| `ChipFilter` | `v-model`, `items`, `selection` | - | `packages/loom/src/components/composites/ChipFilter.vue` |
| `ConfirmationDialog` | `title`, `message`, `actions`, `onConfirm`, `onCancel`, `onSuccess`, `onError`, `data`, `disabled` | `trigger`, `icon`, `title`, `description` | `packages/loom/src/components/composites/ConfirmationDialog.vue` |
| `DialogForm` | `schema`, `fields`, `sections`, `labels`, `validators`, `modelValue`, `initialData`, `load`, `id`, `resource`, `namespace`, `searchParameters`, `context`, `normalizeError`, `completeOnSubmit`, `disabled`, `submitLabel`, `submittingLabel`, `submit`, `name`, `target`, `open`, `title`, `description`, `closeOnSubmitted`, `beforeClose`, `cancelLabel` | `trigger`, `title`, `description`, `header`, `[dynamic]`, `actions`, `footer` | `packages/loom/src/components/composites/DialogForm.vue` |
| `IframePreviewDialog` | `url`, `title` | `trigger`, `title` | `packages/loom/src/components/composites/IframePreviewDialog.vue` |
| `ViewTabs` | `label`, `variant`, `orientation`, `items`, `modelValue`, `record` | `panel` | `packages/loom/src/components/composites/ViewTabs.vue` |
| `LookupInput` | `v-model`, `table`, `context`, `loadDetail`, `searchParameters`, `namespace`, `view`, `multi`, `pick`, `placeholder`, `field`, `label`, `helperMessage`, `error`, `disabled`, `required`, `data`, `load` | `trigger` | `packages/loom/src/components/composites/form-inputs/LookupInput.vue` |
| `TableInput` | `v-model`, `mode`, `fields`, `createRow`, `addLabel`, `table`, `disabled`, `field`, `label`, `helperMessage`, `error`, `required`, `context`, `form`, `toDraft`, `reorderable`, `rowKey` | `[dynamic]`, `create-button`, `table` | `packages/loom/src/components/composites/form-inputs/TableInput.vue` |
| `LocationInput` | `v-model`, `mapProvider`, `operations`, `...commonProps` | - | `packages/loom/src/components/composites/form-inputs/LocationInput.vue` |
| `MultiLocationInput` | `v-model`, `mapProvider`, `operations`, `addLabel`, `emptyLabel`, `...commonProps` | - | `packages/loom/src/components/composites/form-inputs/MultiLocationInput.vue` |

## High-traffic component contracts

See each declaration for constraints on combinations of props.

### [ListView](src/components/views/ListView.vue)

- Props (`ListViewProps<TRecord, TQuery, TFilterInput, TContext>`) `title?: string`, `description?: string`, `actionLabels?: Partial<Record<'create' | 'view' | 'edit' | 'delete', string>>`, `filters?: ListFilters<TQuery, TFilterInput, TContext>`, `filterControls?: ListViewFilterControls`, `bodyVariant?: ListViewBodyVariant`, `exportAccess?: (record?: TRecord) => boolean`, `export?: ListExportConfiguration<TRecord, TQuery, TContext> | boolean`, `table: TableProps<TRecord, TQuery, TContext>`, `createRoute?: RouteTarget | false`, `detailRoute?: ((record: TRecord) => RouteTarget | undefined) | false`, `updateRoute?: ((record: TRecord) => RouteTarget | undefined) | false`, `can?: (operation: ResourceOperation, record?: TRecord) => boolean`, `deleteRecord?: (record: TRecord) => Promise<unknown>`, `recordIdentity?: (record: TRecord) => RecordIdentity`, `deleteRecord: (record: TRecord) => Promise<unknown>`, `recordIdentity: (record: TRecord) => RecordIdentity`, `deleteRecord?: undefined`, `recordIdentity?: never`
- Slots `cell:${string}: { value: unknown; record: TRecord; field: unknown; index: number }`, `collection: CollectionSlotProps<TRecord, TQuery> & { actions?: ListViewSlotActions<TRecord>; rowActions: typeof RowActions; exportControls: ExportControls }`, `row-actions-view: { record: TRecord; can?: ListViewActions<TRecord>["can"]; target: RouteTarget }`, `row-actions-edit: { record: TRecord; can?: ListViewActions<TRecord>["can"]; target: RouteTarget }`, `row-actions-delete: { record: TRecord; can?: ListViewActions<TRecord>["can"]; deleteRecord?: ListViewSlotActions<TRecord>["deleteRecord"]; deleteState: ListViewDeleteState }`, `create-action: { can?: ListViewActions<TRecord>["can"]; target: RouteTarget }`, `resource-action: { exportControls: ExportControls }`, `export-action: { exportControls: ExportControls }`, `column-dialog: { columns: typeof columnFields.value; reset: () => void }`, `header: { exportControls: ExportControls }`, `empty`, `filters: FilterSlotProps { draft, issues, validating, setValue, validate, reset, setError, errorFor, touched, touch, field }`, `context: ListViewContextSlotProps { draft, issues, validating, setValue, validate, reset, setError, errorFor, touched, touch, field, context, loading, error, query }`, `toolbar: { exportControls: ExportControls } & FilterSlotProps`, `body: { table: TableProps<TRecord, TQuery, TContext>; exportControls: ExportControls }`, `footer: { exportControls: ExportControls }`, `row-actions: { record: TRecord }`

### [DetailView](src/components/views/DetailView.vue)

- Props (`DetailViewProps<TRecord, TContext> & { detail: { schema: TSchema } }`) `detail: DetailProps<TRecord, TContext>`, `exportAccess?: (record?: TRecord) => boolean`, `export?: DetailExportConfiguration<TRecord, TContext> | boolean`, `title?: string`, `description?: string`, `actionLabels?: Partial<Record<'edit' | 'delete', string>>`, `backTo?: RouteTarget | false`, `updateRoute?: ((record: TRecord) => RouteTarget | undefined) | false`, `can?: (operation: ResourceOperation, record?: TRecord) => boolean`, `deleteRecord?: (record: TRecord) => Promise<unknown>`, `recordIdentity?: (record: TRecord) => RecordIdentity`, `afterDeleteTo?: RouteTarget | false`, `detail: { schema: TSchema }`
- Slots `header: { record, loading, error, refresh, exportControls, updateTarget, can, deleteRecord, deleteState }`, `title: { record, loading, error, refresh, exportControls, updateTarget, can, deleteRecord, deleteState }`, `description: { record, loading, error, refresh, exportControls, updateTarget, can, deleteRecord, deleteState }`, `export-action: { exportControls }`, `edit-action: { record, can, target }`, `delete-action: { record, can, deleteRecord, deleteState }`, `controls: { record, loading, error, refresh, exportControls, updateTarget, can, deleteRecord, deleteState }`, `loading`, `error: { error, refresh }`, `empty`, `read-error: { error, refresh }`, `body: { record, exportControls, detail }`, `[dynamic]: { ...slotProps ?? {} }`

### [Form](src/components/core/Form.vue)

- Props (`FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>`) `schema: RawSchema<TInput, TOutput>`, `fields: TFields & FormFields<TInput, TKeys, TContext, TFields>`, `sections?: readonly FormSection<string>[]`, `labels?: LabelDictionary`, `validators?: readonly FormValidatorEntry<TInput, TOutput, TContext>[]`, `modelValue?: FormDraft<TInput> | undefined`, `initialData?: FormDraft<TInput>`, `load?: (context: RecordLoadContext) => MaybePromise<FormDraft<TInput> | undefined>`, `id?: RecordIdentity`, `resource?: string`, `namespace?: QueryNamespace`, `searchParameters?: Record<string, unknown>`, `context?: TContext`, `normalizeError?: (error: unknown) => SubmitError`, `completeOnSubmit?: boolean`, `disabled?: boolean`, `submitLabel?: string`, `submittingLabel?: string`, `submit: FormSubmit<TOutput, TResult, TContext>`, `submit?: never`, `modelValue: FormDraft<TInput> | undefined`, `name?: string`, `target?: string`
- Slots `input:${TKey}: FormInputSlotProps<TInput, TKey> { value, draft, field, setValue, setError, error, controlBindings, touched, disabled, validating, formValidating }`, `loading`, `load-error: { readonly error: SubmitError; readonly refresh: () => Promise<void> }`, `actions: FormActionSlotProps<TInput, TOutput, TResult, TContext> { submit, reset, refresh, submitting, submitPending, postWriteError, validating, dirty, inputPending }`

### [TableInput](src/components/composites/form-inputs/TableInput.vue)

- Props (`TableInputCoreProps<TInput, TRow, TContext>`) `mode?: 'dialog'`, `fields?: never`, `createRow?: never`, `addLabel?: never`, `table: TableInputTable<TRow, TContext>`, `disabled?: boolean`, `field?: string`, `label?: string`, `helperMessage?: string`, `error?: string`, `required?: boolean`, `context?: TContext`, `form?: never`, `toDraft?: never`, `reorderable?: false`, `rowKey?: never`, `form: TableInputForm<TInput, TRow, TContext>`, `toDraft: (row: TRow) => FormDraft<TInput>`, `reorderable: true`, `rowKey: NonNullable<TableProps<TRow>['rowKey']>`, `rowKey?: TableProps<TRow>['rowKey']`, `reorderable?: boolean`, `mode: 'inline'`, `fields: InlineArrayFields<TRow> | ((row: TRow, index: number) => InlineArrayFields<TRow>)`, `createRow: () => TRow`, `addLabel?: string`, `table?: never`, `v-model: TRow[]`
- Slots `cell:{key}: { row, index, value, touch, setError, setRow, setValue, error, disabled, id }`, `create-button: { controlBindings }`, `table: { data }`

### [DateInput](src/components/inputs/DateInput.vue)

- Props `placeholder?: string`, `locale?: string`, `inline?: boolean`, `withTimePicker?: boolean`, `defaultToCurrent?: boolean`, `minDate?: Date`, `teleport?: DatepickerTeleportTarget`, `field?: string`, `label?: string`, `helperMessage?: string`, `disabled?: boolean`, `error?: string`, `required?: boolean`, `v-model: string | null | undefined`
- Slots None

### [DateRangeInput](src/components/inputs/DateRangeInput.vue)

- Props `placeholder?: string`, `locale?: string`, `unit?: 'arbitrary' | 'week'`, `inline?: boolean`, `teleport?: DatepickerTeleportTarget`, `field?: string`, `label?: string`, `helperMessage?: string`, `disabled?: boolean`, `error?: string`, `required?: boolean`, `v-model: string[]`
- Slots None

### [SelectInput](src/components/inputs/SelectInput.vue)

- Props `placeholder?: string`, `data?: readonly Option[]`, `load?: OptionLoad<Option>`, `resource?: string`, `namespace?: QueryNamespace`, `searchParameters?: Record<string, unknown>`, `defaultToFirst?: boolean`, `pick?: string`, `view?: string`, `multi?: boolean`, `searchable?: boolean`, `asWhole?: boolean`, `transform?: Record<string, string>`, `onSelect?: (selection: Option | Option[] | null) => void`, `clearable?: boolean`, `field?: string`, `label?: string`, `helperMessage?: string`, `disabled?: boolean`, `error?: string`, `required?: boolean`, `v-model: SelectModelValue`
- Slots None

### [DrawingCanvas](src/components/inputs/DrawingCanvas.vue)

- Props (`DrawingCanvasProps<TMode>`) `mode?: TMode`, `maxSize?: number`, `transform?: FileTransform`, `destination?: TMode extends 'file' ? never : string`, `upload?: TMode extends 'file' ? never : UploadOperation<AssetValue>`, `disabled?: boolean`, `error?: string`, `field?: string`, `label?: string`, `helperMessage?: string`, `required?: boolean`, `width?: number`, `height?: number`, `v-model: FileInputModelValue<TMode, false>`
- Slots None

### [MapView](src/components/utils/MapView.vue)

- Props `mapProvider?: 'openstreetmap' | 'google'`, `location?: { lat: number | string; lng: number | string; address?: string } | null`, `center?: { lat: number | string; lng: number | string }`, `lat?: number | string`, `lng?: number | string`, `zoom?: number`
- Slots `markers`

## Form renderers (`defineForm`)

| Form renderer | Component | Unique props | Source |
|---|---|---|---|
| `text` | `TextInput` | `v-model`, `id`, `name`, `readonly`, `placeholder`, `title`, `prefix`, `suffix`, `icon`, `type`, `constraint`, `field`, `label`, `helperMessage`, `disabled`, `error`, `required` | `packages/loom/src/components/inputs/TextInput.vue` |
| `textarea` | `TextareaInput` | `v-model`, `constraint`, `placeholder`, `rows`, `...commonProps` | `packages/loom/src/components/inputs/TextareaInput.vue` |
| `password` | `PasswordInput` | `v-model`, `id`, `name`, `readonly`, `placeholder`, `title`, `prefix`, `suffix`, `icon`, `field`, `label`, `helperMessage`, `disabled`, `error`, `required`, `constraint`, `inputClass` | `packages/loom/src/components/inputs/PasswordInput.vue` |
| `number` | `NumberInput` | `v-model`, `suffix`, `prefix`, `icon`, `placeholder`, `defaultValue`, `locale`, `currency`, `...commonProps` | `packages/loom/src/components/inputs/NumberInput.vue` |
| `select` | `SelectInput` | `v-model`, `placeholder`, `data`, `load`, `resource`, `namespace`, `searchParameters`, `defaultToFirst`, `pick`, `view`, `multi`, `searchable`, `asWhole`, `transform`, `onSelect`, `clearable`, `...commonProps` | `packages/loom/src/components/inputs/SelectInput.vue` |
| `radio` | `RadioGroupInput` | `v-model`, `data`, `load`, `resource`, `namespace`, `view`, `pick`, `variant`, `direction`, `defaultValue`, `searchParameters`, `...commonProps` | `packages/loom/src/components/inputs/RadioGroupInput.vue` |
| `date` | `DateInput` | `v-model`, `placeholder`, `locale`, `inline`, `withTimePicker`, `defaultToCurrent`, `minDate`, `teleport`, `...commonProps` | `packages/loom/src/components/inputs/DateInput.vue` |
| `daterange` | `DateRangeInput` | `v-model`, `placeholder`, `locale`, `unit`, `inline`, `teleport`, `...commonProps` | `packages/loom/src/components/inputs/DateRangeInput.vue` |
| `month` | `MonthInput` | `v-model`, `locale`, `inline`, `defaultToCurrent`, `placeholder`, `minDate`, `teleport`, `...commonProps` | `packages/loom/src/components/inputs/MonthInput.vue` |
| `year` | `YearInput` | `v-model`, `placeholder`, `locale`, `inline`, `defaultToCurrent`, `teleport`, `...commonProps` | `packages/loom/src/components/inputs/YearInput.vue` |
| `time` | `TimeInput` | `v-model`, `placeholder`, `locale`, `defaultToCurrent`, `teleport`, `...commonProps` | `packages/loom/src/components/inputs/TimeInput.vue` |
| `checkbox` | `CheckboxInput` | `v-model`, `onToggle`, `onActive`, `onDeactive`, `description`, `checked`, `static`, `...commonProps` | `packages/loom/src/components/inputs/CheckboxInput.vue` |
| `checkbox-group` | `CheckboxGroupInput` | `v-model`, `pick`, `view`, `searchParameters`, `data`, `load`, `resource`, `namespace`, `uniqueIDAs`, `...commonProps` | `packages/loom/src/components/inputs/CheckboxGroupInput.vue` |
| `switch` | `SwitchInput` | `v-model`, `onToggle`, `onActive`, `onDeactive`, `label`, `description`, `disabled`, `field`, `helperMessage`, `error`, `required` | `packages/loom/src/components/inputs/SwitchInput.vue` |
| `file` | `FileInput` | `v-model`, `mode`, `accept`, `maxSize`, `multi`, `limit`, `transform`, `destination`, `upload`, `disabled`, `error`, `field`, `label`, `helperMessage`, `required` | `packages/loom/src/components/inputs/FileInput.vue` |
| `image` | `ImageInput` | `v-model`, `mode`, `accept`, `maxSize`, `multi`, `limit`, `transform`, `destination`, `upload`, `disabled`, `error`, `field`, `label`, `helperMessage`, `required`, `disableInformation`, `additionalInfo` | `packages/loom/src/components/inputs/ImageInput.vue` |
| `tag` | `TagInput` | `v-model`, `prefix`, `suffix`, `icon`, `placeholder`, `constraint`, `separator`, `validator`, `...commonProps` | `packages/loom/src/components/inputs/TagInput.vue` |
| `color` | `ColorInput` | `v-model`, `presetColors`, `placeholder`, `...commonProps` | `packages/loom/src/components/inputs/ColorInput.vue` |
| `lookup` | `LookupInput` | `v-model`, `table`, `context`, `loadDetail`, `searchParameters`, `namespace`, `view`, `multi`, `pick`, `placeholder`, `field`, `label`, `helperMessage`, `error`, `disabled`, `required`, `data`, `load` | `packages/loom/src/components/composites/form-inputs/LookupInput.vue` |
| `location` | `LocationInput` | `v-model`, `mapProvider`, `operations`, `...commonProps` | `packages/loom/src/components/composites/form-inputs/LocationInput.vue` |
| `multi-location` | `MultiLocationInput` | `v-model`, `mapProvider`, `operations`, `addLabel`, `emptyLabel`, `...commonProps` | `packages/loom/src/components/composites/form-inputs/MultiLocationInput.vue` |
| `rich-text` | `RichTextInput` | `v-model`, `contentType`, `height`, `...commonProps` | `packages/loom/src/components/inputs/RichTextInput.vue` |
| `icon-select` | `IconSelectInput` | `v-model`, `...commonProps` | `packages/loom/src/components/inputs/IconSelectInput.vue` |
| `table` | `TableInput` | `v-model`, `mode`, `fields`, `createRow`, `addLabel`, `table`, `disabled`, `field`, `label`, `helperMessage`, `error`, `required`, `context`, `form`, `toDraft`, `reorderable`, `rowKey` | `packages/loom/src/components/composites/form-inputs/TableInput.vue` |
| `separator` | `FormSeparator` | `label` | `packages/loom/src/components/composites/form-inputs/FormSeparator.vue` |
| `canvas` | `DrawingCanvas` | `v-model`, `mode`, `maxSize`, `transform`, `destination`, `upload`, `disabled`, `error`, `field`, `label`, `helperMessage`, `required`, `width`, `height` | `packages/loom/src/components/inputs/DrawingCanvas.vue` |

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
| `defineForm` | `defineForm<TSchema, TFields>(definition: { schema, fields, sections, labels, validators, submit })` | `packages/loom/src/forms/defineForm.ts` |
| `defineTable` | `defineTable<TSchema, TColumns, TLabels?>(definition: TableArgument<TSchema, TColumns> & { readonly labels?: TLabels })` | `packages/loom/src/tables/defineTable.ts` |
| `defineDetail` | `defineDetail<TSchema, TFields, TLabels?>(definition: DetailArgument<TSchema, TFields> & { readonly labels?: TLabels })` | `packages/loom/src/details/defineDetail.ts` |
| `defineResource` | `defineResource<TIdentityFunction, TDefinition>(definition: TDefinition | LoadedResourceDefinition<TIdentityFunction, ResourceRec...)` | `packages/loom/src/resources/defineResource.ts` |
| `useCollection` | `useCollection<TRecord, TQuery>(sourceGetter: () => CollectionProps<TRecord, TQuery>, options?: UseCollectionOptions)` | `packages/loom/src/components/core/useCollection.ts` |
| `useRecord` | `useRecord<TRecord, TContext?>(sourceGetter: () => DetailProps<TRecord, TContext>)` | `packages/loom/src/components/core/useRecord.ts` |
| `useLoader` | `useLoader<TContext, TResult>(options: LoaderOptions<TContext, TResult>)` | `packages/loom/src/query/loader.ts` |
| `useNamespacedQuery` | `useNamespacedQuery(options: NamespacedQueryOptions)` | `packages/loom/src/query/namespace.ts` |
| `downloadBlob` | `downloadBlob(response: Response, fallbackFilename: string)` | `packages/loom/src/services/download.ts` |
| `parseFilenameFromContentDisposition` | `parseFilenameFromContentDisposition(header: string | null)` | `packages/loom/src/services/download.ts` |

- In `defineTable` and `defineDetail`, put display titles in top-level `labels`. Use entry `label` for an override. Table columns accept `sortable` and `read`. When a column sets `cell`, put `read` and `format` inside `cell`.
- Each module in `apps/web/src/manifest/navigation.ts` declares `kind`, `name`, `title`, `icon`, `description`, and `routes` for `VisibleNavigationModule`. Append new modules after the existing entries.

## Resource custom commands and exports

- In `defineResource`, declare writes as command objects (`{ permission, run }`) and read-only loaders as functions in `actions`.
- Command options `run`, `permission`, `routePermission`, `visible`, `route`, `invalidates`. Use the bound command at `resource.actions.name`.
- Bound command members `can`, `run`, `route`, `withContext`. Call `withContext({ record })` for record access checks. Pass the same operation arguments to `can(...args)` and `run(...args)`. `run` checks access and invalidates queries after success.
- Set `exports.list.downloads` for custom downloads in the list export menu. Type `downloads?: readonly ExportDownloadOption<TQuery>[]`. Each entry has `label: string`, `run(context: { query: TQuery; signal: AbortSignal }): MaybePromise<void>`.

## Resource and web transport helpers

- `@southneuhof/loom` resource API: `defineResource(definition)`
  - `defineResource` keys: `key`, `identity`, `list`, `create`, `detail`, `update`, `delete`, `exports`, `actions`
  - `create` / `update` / `delete` write options include: `successMessage`, `backTo`, `defaultTo`, `permission`, `route`, `visible`, `invalidates`
- `@/framework/hono`: `runHonoMutation(operation, request)`, `createHonoResourceActions(route, options?)`, `parseHonoResponse(response)`
- `defineResource.delete.run` receives a record. `createHonoResourceActions(...).delete` takes an ID. Use `run: (record) => api.delete(record.id)`.
- `@/framework/schema`: `checkedHonoRecordSchema(_route, schema)`, `checkedHonoResponseRecordSchema(_endpoint, schema)`, `checkedHonoCreateSchema(_route, schema)`, `checkedHonoUpdateSchema(_route, schema)`
