<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed, defineAsyncComponent, getCurrentScope, h, ref, shallowRef, useSlots, watch, type FunctionalComponent, type PropType } from 'vue'
import { FlexRender, getCoreRowModel, getExpandedRowModel, useVueTable, type Column, type ColumnDef, type ColumnSizingInfoState, type ColumnSizingState, type ExpandedState, type Header, type Row, type VisibilityState } from '@tanstack/vue-table'
import type { QueryValues } from '../../query/contracts'
import type { RowReorderPayload, SubtreeFooterRows, TableContentProps, TableFooterRow, TreeRowScope } from './contracts'
import { createSchemaRuntime, schemaOutputKeys, schemaSortByValues } from '../../schemas/schemaRuntime'
import { displayFieldForRecord, formatDisplayValue, readDisplayValue, resolveDisplayFields, type ResolvedDisplayField } from '../../display/resolveDisplay'
import DisplayValue from '../../display/DisplayValue.vue'

import { useRendererRegistry } from '../../renderers/registry'
import { IconButton, Select, SelectContent, SelectItem, SelectTrigger } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import LoadingState from '../base/LoadingState.vue'
import { useTablePreferences } from './useTablePreferences'
import { useScrollOverflow } from './useScrollOverflow'
import { useTreeCollapseFocus } from './useTreeCollapseFocus'
import TableFooterRows from './TableFooterRows.vue'
import { createReusableTemplate } from '@vueuse/core'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'

const Draggable = defineAsyncComponent(() => import('vuedraggable'))

interface TableTreeHierarchy<TRecord extends object> {
  children: (record: TRecord) => readonly TRecord[]
  keyFor: (record: TRecord) => string
  treeColumn: string
  expandedKeys: readonly string[]
  parentKeys: ReadonlyMap<string, string | null>
  onExpandedKeysChange: (keys: string[]) => void
}

type TableContentRendererProps<TRecord extends object, TQuery extends object, TContext extends object> = TableContentProps<TRecord, TQuery, TContext> & {
  hierarchy?: TableTreeHierarchy<TRecord>
  subtreeFooterRows?: SubtreeFooterRows<TRecord>
}

const props = withDefaults(defineProps<TableContentRendererProps<TRecord, TQuery, TContext>>(), {
  pagination: 'always',
  pageSizeOptions: () => [10, 25, 50, 100],
  defaultPageSize: 10,
  minColumnWidth: 96,
  maxColumnWidth: 360,
})

const emit = defineEmits<{
  (event: 'update:query', query: QueryValues): void
  (event: 'update:visibleColumns', columns: string[]): void
  (event: 'update:columnSizing', sizes: ColumnSizingState): void
  (event: 'row-click', record: TRecord, index: number): void
  (event: 'row-reorder', payload: RowReorderPayload<TRecord>): void
}>()

defineSlots<{
  [name: string]: unknown
}>()

const renderers = useRendererRegistry('display')
const uiDefaults = useFrameworkUiDefaults()
const slots = useSlots()
type RowBindings = { row: Row<TRecord>; index: number; tree?: TreeRowScope<TRecord>['tree'] }
const [DefineRow, ReuseRow] = createReusableTemplate<RowBindings>({
  props: {
    row: Object as PropType<Row<TRecord>>,
    index: Number,
    tree: Object as PropType<RowBindings['tree']>,
  },
})
const RenderRow: FunctionalComponent<RowBindings> = (props, { attrs }) => h(ReuseRow, { ...attrs, ...props })
RenderRow.props = ['row', 'index', 'tree']
RenderRow.inheritAttrs = false
const tableContext = computed(() => (props.context ?? {}) as TContext)
const activeQuery = computed(() => props.query as unknown as QueryValues)

const recordKeys = computed(() => schemaOutputKeys(props.schema))
const querySchemaRuntime = computed(() => (props.querySchema ? createSchemaRuntime(props.querySchema) : undefined))
const queryKeys = computed(() => querySchemaRuntime.value?.inputKeys)
const querySortKeys = computed(() => (props.querySchema ? schemaSortByValues(props.querySchema) : undefined))
const fields = computed(() => {
  const resolved = resolveDisplayFields({
    surface: 'table',
    entries: props.columns,
    labels: props.labels,
    context: tableContext.value,
    recordKeys: recordKeys.value,
    queryKeys: queryKeys.value,
    querySortKeys: querySortKeys.value,
  })
  for (const field of resolved) {
    if (field.renderer) renderers.require(field.renderer)
  }
  return resolved
})
const fieldKeys = computed(() => fields.value.map((field) => field.key))
const minimumColumnWidth = computed(() => (Number.isFinite(props.minColumnWidth) && props.minColumnWidth! > 0 ? props.minColumnWidth! : 96))
const maximumColumnWidth = computed(() => (Number.isFinite(props.maxColumnWidth) && props.maxColumnWidth! > 0 ? props.maxColumnWidth! : 360))
const preferences = useTablePreferences(() => props.namespace, fieldKeys, minimumColumnWidth, {
  visibility: () => props.visibleColumns === undefined,
  sizing: () => props.columnSizing === undefined,
})
const columnVisibility = computed<VisibilityState>(() => {
  const visible = new Set(props.visibleColumns ?? preferences.visibleKeys.value)
  if (props.hierarchy) visible.add(props.hierarchy.treeColumn)
  return Object.fromEntries(fieldKeys.value.map((key) => [key, visible.has(key)]))
})

const scope = getCurrentScope()
const resizeDraft = shallowRef<ColumnSizingState>()
const columnSizing = computed(() => resizeDraft.value ?? props.columnSizing ?? preferences.sizes.value)
const columnSizingInfo = shallowRef<ColumnSizingInfoState>({
  startOffset: null,
  startSize: null,
  deltaOffset: null,
  deltaPercentage: null,
  isResizingColumn: false,
  columnSizingStart: [],
})
const effectiveQuery = computed<QueryValues>(() => {
  if (!props.reorderable) return activeQuery.value
  const { page: _page, limit: _limit, sort_by: _sortBy, sort: _sort, ...filters } = activeQuery.value
  return filters
})

const rows = computed(() => props.records)
const orderedRows = shallowRef<TRecord[]>([])
const tableData = computed<TRecord[]>(() => (props.reorderable ? orderedRows.value : rows.value))
watch(
  rows,
  (next) => {
    orderedRows.value = [...next]
  },
  { immediate: true }
)
const meta = computed(() => props.meta)
const empty = computed(() => props.empty)
const totalPage = computed(() => meta.value?.totalPage)
const showPagination = computed(() => !props.reorderable && totalPage.value != null && props.pagination !== false && (props.pagination === 'always' || totalPage.value > 1))
const defaultPageSize = computed(() => (Number.isInteger(props.defaultPageSize) && props.defaultPageSize! > 0 ? props.defaultPageSize! : 10))
const pageSizeOptions = computed(() => {
  const values = props.pageSizeOptions!.filter((value) => Number.isInteger(value) && value > 0)
  const current = Number(activeQuery.value.limit ?? defaultPageSize.value)
  return [...new Set([...values, current])].sort((left, right) => left - right)
})
const pageStart = computed(() => {
  const total = meta.value?.total
  if (total == null || total === 0) return 0
  return pagination.value.pageIndex * pagination.value.pageSize + 1
})
const pageEnd = computed(() => {
  const total = meta.value?.total
  if (total == null || pageStart.value === 0) return 0
  return Math.min(total, pageStart.value + rows.value.length - 1)
})
const sorting = computed(() => {
  const { sort_by, sort } = activeQuery.value
  const field = fields.value.find((entry) => (entry.sortKey ?? entry.key) === String(sort_by))
  return field ? [{ id: field.key, desc: sort === 'desc' }] : []
})
const pagination = computed(() => ({
  pageIndex: Math.max(0, Number(activeQuery.value.page ?? 1) - 1),
  pageSize: Number(activeQuery.value.limit ?? defaultPageSize.value),
}))
type ColumnMeta = { field: ResolvedDisplayField<TRecord, TContext> }
const columns = computed<(ColumnDef<TRecord> & { meta: ColumnMeta })[]>(() =>
  fields.value.map((field) => ({
    id: field.key,
    header: field.label,
    meta: { field },
    accessorFn: (record) => readDisplayValue(record, field, tableContext.value),
    enableHiding: field.key !== props.hierarchy?.treeColumn,
    enableResizing: true,
    minSize: minimumColumnWidth.value,
    enableSorting: field.sortable === true && !props.reorderable,
    sortDescFirst: false,
  }))
)

function updateQuery(patch: QueryValues) {
  emit('update:query', { ...activeQuery.value, ...patch })
}

function refreshCollection() {
  return props.refresh?.() ?? Promise.resolve()
}

function setPageSize(value: unknown) {
  const limit = Number(value)
  if (!Number.isInteger(limit) || limit <= 0) return
  table.setPageSize(limit)
}

function normalizeColumnSizing(next: ColumnSizingState) {
  return Object.fromEntries(
    Object.entries(next)
      .filter(([key, value]) => fieldKeys.value.includes(key) && Number.isFinite(value))
      .map(([key, value]) => [key, Math.max(minimumColumnWidth.value, value)])
  )
}

function commitColumnSizing(next: ColumnSizingState) {
  const normalized = normalizeColumnSizing(next)
  if (props.columnSizing === undefined) preferences.setSizes(normalized)
  emit('update:columnSizing', { ...normalized })
}

function rowIdentity(record: TRecord) {
  if (props.hierarchy) return props.hierarchy.keyFor(record)
  if (!props.rowKey) throw new Error('[loom] Table reorderable mode requires rowKey.')
  const value = typeof props.rowKey === 'function' ? props.rowKey(record) : Reflect.get(record, props.rowKey)
  if (typeof value !== 'string' && typeof value !== 'number') throw new Error('[loom] Table rowKey must return a string or number.')
  return String(value)
}

watch(
  orderedRows,
  (next) => {
    if (!props.reorderable) return
    const identities = next.map(rowIdentity)
    if (new Set(identities).size !== identities.length) throw new Error('[loom] Table reorderable rows require unique rowKey values.')
  },
  { immediate: true }
)

function reorder(event: { oldIndex?: number; newIndex?: number }) {
  if (event.oldIndex == null || event.newIndex == null || event.oldIndex === event.newIndex) return
  emit('row-reorder', { rows: [...orderedRows.value], oldIndex: event.oldIndex, newIndex: event.newIndex, moved: orderedRows.value[event.newIndex], query: effectiveQuery.value })
}

const expanded = computed(() => Object.fromEntries((props.hierarchy?.expandedKeys ?? []).map((key) => [key, true])))
const table = useVueTable<TRecord>({
  get data() {
    return tableData.value
  },
  get columns() {
    return columns.value
  },
  state: {
    get sorting() { return sorting.value },
    get pagination() { return pagination.value },
    get expanded() { return expanded.value },
    get columnVisibility() { return columnVisibility.value },
    get columnSizing() { return columnSizing.value },
    get columnSizingInfo() { return columnSizingInfo.value },
  },
  get pageCount() {
    return totalPage.value ?? -1
  },
  getCoreRowModel: getCoreRowModel(),
  getExpandedRowModel: getExpandedRowModel(),
  getSubRows: (record) => (props.hierarchy ? [...props.hierarchy.children(record)] : undefined),
  autoResetExpanded: false,
  manualSorting: true,
  manualPagination: !props.reorderable,
  getRowId: props.rowKey !== undefined || props.hierarchy ? (record) => rowIdentity(record) : undefined,
  enableMultiSort: false,
  enableSortingRemoval: false,
  enableColumnResizing: true,
  columnResizeMode: 'onChange',
  onColumnSizingChange: (updater) => {
    const next = typeof updater === 'function' ? updater(columnSizing.value) : updater
    resizeDraft.value = normalizeColumnSizing(next)
  },
  onColumnSizingInfoChange: (updater) => {
    const previous = columnSizingInfo.value
    const next = typeof updater === 'function' ? updater(previous) : updater
    columnSizingInfo.value = next
    if (previous.isResizingColumn && next.isResizingColumn === false) {
      const draft = resizeDraft.value
      resizeDraft.value = undefined
      if (draft && scope?.active) commitColumnSizing(draft)
    }
  },
  onSortingChange: (updater) => {
    const next = typeof updater === 'function' ? updater(sorting.value) : updater
    const sort = next[0]
    if (!sort) return
    const field = fields.value.find((entry) => entry.key === sort.id)
    updateQuery({ sort_by: field?.sortKey ?? field?.key ?? sort.id, sort: sort.desc ? 'desc' : 'asc', page: 1 })
  },
  onPaginationChange: (updater) => {
    const next = typeof updater === 'function' ? updater(pagination.value) : updater
    if (next.pageSize !== pagination.value.pageSize) {
      updateQuery({ page: 1, limit: next.pageSize })
    } else if (next.pageIndex >= 0 && (totalPage.value == null || next.pageIndex < totalPage.value)) {
      updateQuery({ page: next.pageIndex + 1, limit: next.pageSize })
    }
  },
  onExpandedChange: (updater) => {
    const hierarchy = props.hierarchy
    if (!hierarchy) return
    const current: ExpandedState = Object.fromEntries(hierarchy.expandedKeys.map((key) => [key, true]))
    const next = typeof updater === 'function' ? updater(current) : updater
    hierarchy.onExpandedKeysChange(next === true ? [] : Object.keys(next).filter((key) => next[key]))
  },
})

type BodyEntry =
  | { kind: 'record'; key: string; row: Row<TRecord>; index: number; tree?: TreeRowScope<TRecord>['tree'] }
  | { kind: 'footer'; key: string; owner: string; rows: readonly TableFooterRow[] }

const bodyEntries = computed<BodyEntry[]>(() => {
  if (props.reorderable) return []
  const rows = table.getRowModel().rows
  const entries: BodyEntry[] = []
  const footers: { depth: number; entry: Extract<BodyEntry, { kind: 'footer' }> }[] = []
  for (const [index, row] of rows.entries()) {
    let footer = footers.at(-1)
    while (footer && footer.depth >= row.depth) {
      entries.push(footer.entry)
      footers.pop()
      footer = footers.at(-1)
    }
    const tree = props.hierarchy ? treeContext(row) : undefined
    entries.push({ kind: 'record', key: `record:${row.id}`, row, index, tree })
    const subtree = tree && props.subtreeFooterRows?.({ record: row.original, index, tree })
    if (subtree?.length) footers.push({ depth: row.depth, entry: { kind: 'footer', key: `footer:${row.id}`, owner: row.id, rows: subtree } })
  }
  for (const footer of footers.reverse()) entries.push(footer.entry)
  return entries
})

const { registerTreeRow, setDisclosureElement } = useTreeCollapseFocus(() => props.hierarchy)
const { scrollContainer, tableElement, canScrollLeft, canScrollRight, updateScrollOverflow } = useScrollOverflow()
const visibleColumns = computed(() => table.getVisibleLeafColumns())
const footerColumns = computed(() => visibleColumns.value.map(columnField))
const tableMinimumWidth = computed(() => table.getTotalSize() + (slots['row-actions'] ? 64 : 0))
watch([visibleColumns, tableData, columnSizing], updateScrollOverflow, { flush: 'post' })

function treeContext(row: Row<TRecord>): TreeRowScope<TRecord>['tree'] {
  return {
    key: row.id,
    depth: row.depth,
    parentKey: row.parentId ?? null,
    hasChildren: row.getCanExpand(),
    expanded: row.getIsExpanded(),
    toggleExpanded: () => row.toggleExpanded(),
  }
}

function columnField(column: Column<TRecord>) {
  return (column.columnDef.meta as ColumnMeta).field
}

function startResize(event: MouseEvent | TouchEvent, header: Header<TRecord, unknown>) {
  if (columnSizingInfo.value.isResizingColumn) return
  if ('button' in event ? event.button !== 0 : event.touches.length !== 1) return
  const handle = event.currentTarget
  if (!(handle instanceof HTMLElement)) return
  const column = header.column
  const width = columnSizing.value[column.id] ?? handle.closest('th')?.getBoundingClientRect().width
  if (width != null) resizeDraft.value = { ...columnSizing.value, [column.id]: width }
  header.getResizeHandler(handle.ownerDocument)(event)
}

function resolvedCells(row: Row<TRecord>) {
  return row.getVisibleCells().map(({ column }) => {
    const base = columnField(column)
    const field = displayFieldForRecord(row.original, base, tableContext.value)
    const value = formatDisplayValue(readDisplayValue(row.original, field), field)
    const label = typeof value === 'string' || typeof value === 'number' ? String(value) : undefined
    const slot = `cell:${field.key}`
    const hasSlot = Boolean(slots[slot])
    const width = columnSizing.value[column.id]
    return {
      field, value, label, slot, hasSlot,
      style: {
        maxWidth: width == null ? undefined : `${width}px`,
        marginInlineStart: base.align === 'end' ? 'auto' : undefined,
        marginInline: base.align === 'center' ? 'auto' : undefined,
      },
      title: field.renderer || hasSlot ? undefined : label,
    }
  })
}
</script>

<template>
  <div class="is-table flex flex-col gap-3 text-sm text-on-surface" :class="{ 'is-tree-table': Boolean(props.hierarchy) }">
    <DefineRow v-slot="{ row, index, tree }">
      <tr
        :ref="tree ? (element) => registerTreeRow(element, tree.key, false) : undefined"
        :data-tree-key="tree?.key"
        class="group transition-none hover:bg-primary/8 focus-within:bg-primary/10 active:bg-primary/10"
        @click="emit('row-click', row.original, index)"
      >
        <td v-if="$slots['row-prefix']" class="w-px whitespace-nowrap pl-3 py-2" :class="props.reorderable ? 'pr-3' : 'pr-0'" style="width: 1%" @click.stop>
          <slot name="row-prefix" v-bind="{ record: row.original, index, tree }" />
        </td>
        <td
          v-for="cell in resolvedCells(row)"
          :key="cell.field.key"
          :style="{ textAlign: cell.field.align }"
          :class="[cell.field.class, tree && cell.field.key === props.hierarchy?.treeColumn ? 'whitespace-normal' : 'whitespace-nowrap']"
          class="px-4 py-3.5 text-on-surface"
        >
          <div
            :class="tree && cell.field.key === props.hierarchy?.treeColumn ? 'is-tree-table-cell flex min-w-0 gap-2' : undefined"
            :style="tree && cell.field.key === props.hierarchy?.treeColumn ? { '--loom-tree-depth': tree.depth } : undefined"
          >
            <template v-if="tree && cell.field.key === props.hierarchy?.treeColumn">
              <IconButton
                v-if="tree.hasChildren"
                :ref="(element) => setDisclosureElement(tree.key, element)"
                variant="standard"
                type="button"
                class="is-tree-table-disclosure h-8 w-8 min-w-8 shrink-0 aspect-square p-1"
                :ariaLabel="`${tree.expanded ? uiDefaults.collapseLabel : uiDefaults.expandLabel} ${cell.label ?? 'row'}`"
                v-bind="{ 'aria-expanded': String(tree.expanded) }"
                @click.stop="tree.toggleExpanded()"
              >
                <Icon :name="tree.expanded ? 'arrow-down-s' : 'arrow-right-s'" size="base" />
              </IconButton>
              <span v-else aria-hidden="true" class="is-tree-table-disclosure-spacer inline-block h-8 w-8 shrink-0" />
            </template>
            <div
              class="is-table-cell-value"
              :class="{ 'is-table-cell-value--rich': cell.field.renderer, 'is-tree-table-label min-w-0 flex-1': tree && cell.field.key === props.hierarchy?.treeColumn }"
              :style="cell.style"
              :title="cell.title"
            >
              <slot v-if="cell.hasSlot" :name="cell.slot" :value="cell.value" :field="cell.field" v-bind="{ record: row.original, index, tree }" />
              <DisplayValue v-else :value="cell.value" :record="row.original" :field="cell.field" :index="index" />
            </div>
          </div>
        </td>
        <td
          v-if="$slots['row-actions']"
          class="is-table-row-action sticky right-0 z-10 w-px whitespace-nowrap px-3 py-2 text-right transition-none before:pointer-events-none before:absolute before:inset-y-0 before:content-['']"
          @click.stop
        >
          <slot name="row-actions" v-bind="{ record: row.original, index, tree }" />
        </td>
      </tr>
    </DefineRow>
    <div v-if="props.loading" class="flex min-h-40 items-center justify-center rounded-xl bg-surface-container px-6 py-10 text-on-surface-variant">
      <slot name="loading">
        <LoadingState class="min-h-0" />
      </slot>
    </div>

    <div v-else-if="props.error && rows.length === 0" class="flex min-h-40 items-center justify-center rounded-xl px-6 py-10">
      <slot name="error" :error="props.error">
        <p role="alert">{{ props.error?.message }}</p>
      </slot>
    </div>

    <div v-else-if="empty" class="flex min-h-40 items-center justify-center rounded-xl px-6 py-10">
      <slot name="empty">
        <p>No data</p>
      </slot>
    </div>

    <template v-else>
      <div v-if="props.error" class="rounded-xl bg-error-container px-4 py-3 text-on-error-container">
        <slot name="error" :error="props.error">
          <p role="alert">{{ props.error.message }}</p>
        </slot>
      </div>
      <slot
        v-if="$slots.collection"
        name="collection"
        :records="props.records"
        :meta="props.meta"
        :context="props.resultContext"
        :loading="false"
        :error="props.error"
        :empty="false"
        :query="props.query"
        :refresh="refreshCollection"
        :update-query="props.updateQuery ?? updateQuery"
      />
      <div
        v-else
        ref="scrollContainer"
        class="is-table-scroll overflow-x-auto rounded-xl"
        v-bind="{ 'data-overflow-x': canScrollLeft || canScrollRight ? 'true' : undefined }"
        :class="{
          'is-table-scroll--left': canScrollLeft,
          'is-table-scroll--right': canScrollRight,
        }"
        @scroll="updateScrollOverflow"
      >
        <table
          ref="tableElement"
          :class="{ 'is-table-compact': props.density === 'compact' }"
          class="w-full border-collapse table-auto"
          :style="{ minWidth: `${tableMinimumWidth}px`, '--loom-table-cell-max-width': `${maximumColumnWidth}px` }"
        >
          <colgroup>
            <col v-if="$slots['row-prefix']" style="width: 1%" />
            <col v-for="column in visibleColumns" :key="column.id" :style="columnSizing[column.id] == null ? undefined : { width: `${column.getSize()}px` }" />
            <col v-if="$slots['row-actions']" style="width: 1%" />
          </colgroup>
          <thead class="bg-surface-container-high text-on-surface-variant">
            <tr v-for="group in table.getHeaderGroups()" :key="group.id">
              <th v-if="$slots['row-prefix']" scope="col" class="w-px whitespace-nowrap border-b border-outline-variant bg-surface-container-high px-3 py-2" style="width: 1%" />
              <th
                v-for="header in group.headers"
                :key="header.id"
                scope="col"
                :style="{ textAlign: columnField(header.column).align }"
                :class="columnField(header.column).headerClass"
                class="relative whitespace-nowrap text-start border-b border-outline-variant px-4 py-2 text-xs font-semibold"
              >
                <button
                  v-if="header.column.getCanSort()"
                  type="button"
                  class="m3-state-layer [--md-state-layer-color:var(--md-sys-color-primary)] -mx-2 inline-flex rounded-md px-2 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  @click="header.column.toggleSorting()"
                >
                  <FlexRender :render="header.column.columnDef.header" :props="header.getContext()" />
                </button>
                <FlexRender v-else :render="header.column.columnDef.header" :props="header.getContext()" />
                <button
                  type="button"
                  v-if="header.column.getCanResize()"
                  class="absolute inset-y-0 right-0 w-3 touch-none cursor-col-resize opacity-0 hover:opacity-100 focus-visible:opacity-100"
                  aria-label="Resize column"
                  role="separator"
                  aria-orientation="vertical"
                  :class="{ 'opacity-100': header.column.getIsResizing() }"
                  @mousedown.prevent="startResize($event, header)"
                  @touchstart.prevent="startResize($event, header)"
                />
              </th>
              <th
                v-if="$slots['row-actions']"
                scope="col"
                class="sticky right-0 z-10 w-px whitespace-nowrap border-b border-outline-variant bg-surface-container-high px-4 py-2 text-right text-xs font-semibold"
              />
            </tr>
          </thead>
          <Draggable v-if="props.reorderable" v-model="orderedRows" tag="tbody" :item-key="rowIdentity" class="divide-y divide-outline/[12%]" @end="reorder">
            <template #item="{ element: record, index }">
              <RenderRow :row="table.getRow(rowIdentity(record))" :index="index" />
            </template>
          </Draggable>
          <tbody v-else class="divide-y divide-outline/[12%]">
            <template v-for="entry in bodyEntries" :key="entry.key">
              <RenderRow v-if="entry.kind === 'record'" :row="entry.row" :index="entry.index" :tree="entry.tree" />
              <TableFooterRows
                v-else
                :rows="entry.rows"
                :columns="footerColumns"
                :prefix="Boolean($slots['row-prefix'])"
                :actions="Boolean($slots['row-actions'])"
                :row-mounted="(element) => registerTreeRow(element, entry.owner, true)"
              />
            </template>
          </tbody>
          <tfoot v-if="props.footerRows?.length">
            <TableFooterRows :rows="props.footerRows" :columns="footerColumns" :prefix="Boolean($slots['row-prefix'])" :actions="Boolean($slots['row-actions'])" />
          </tfoot>
        </table>
      </div>

      <nav v-if="showPagination" class="flex flex-wrap items-center justify-between gap-3 px-1 pt-1" aria-label="Pagination">
        <div class="flex items-center gap-1">
          <IconButton variant="standard" ariaLabel="Previous page" :disabled="!table.getCanPreviousPage()" @click="table.previousPage()">
            <Icon name="arrow-left-s" />
          </IconButton>
          <span class="min-w-8 rounded-md text-center text-xs font-medium tabular-nums text-muted"> {{ pagination.pageIndex + 1 }} / {{ totalPage }} </span>
          <IconButton variant="standard" ariaLabel="Next page" :disabled="!table.getCanNextPage()" @click="table.nextPage()">
            <Icon name="arrow-right-s" />
          </IconButton>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <slot name="pagination-summary" :start="pageStart" :end="pageEnd" :total="meta?.total" :query="activeQuery">
            <span v-if="meta?.total != null" class="text-xs text-on-surface-variant">Showing data {{ pageStart }}–{{ pageEnd }} out of {{ meta.total }}</span>
          </slot>
          <slot name="page-size-control" :options="pageSizeOptions" :limit="pagination.pageSize" :set-page-size="setPageSize">
            <Select :model-value="String(pagination.pageSize)" @update:model-value="setPageSize">
              <SelectTrigger variant="filled" v-bind="{ 'aria-label': 'Rows per page' }" />
              <SelectContent align="start" :side-offset="4" class="min-w-[max(var(--m3-trigger-width),6rem)]">
                <SelectItem v-for="option in pageSizeOptions" :key="option" :value="String(option)">{{ option }}</SelectItem>
              </SelectContent>
            </Select>
          </slot>
        </div>
      </nav>
    </template>
  </div>
</template>

<style scoped>
.is-table-scroll--left {
  box-shadow: inset 12px 0 10px -10px rgb(var(--md-sys-color-shadow) / 0.16);
}

.is-table-scroll--right {
  box-shadow: inset -12px 0 10px -10px rgb(var(--md-sys-color-shadow) / 0.16);
}

.is-table-scroll--left.is-table-scroll--right {
  box-shadow:
    inset 12px 0 10px -10px rgb(var(--md-sys-color-shadow) / 0.16),
    inset -12px 0 10px -10px rgb(var(--md-sys-color-shadow) / 0.16);
}

.is-table-cell-value {
  display: block;
  max-width: var(--loom-table-cell-max-width, 360px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.is-table-cell-value--rich {
  overflow-wrap: anywhere;
  white-space: normal;
}

.is-tree-table-cell {
  align-items: center;
  min-width: 0;
  padding-inline-start: calc(var(--loom-tree-indent, 1rem) * var(--loom-tree-depth, 0));
}

.is-tree-table-label {
  overflow-wrap: anywhere;
}

.is-table-row-action {
  --is-table-row-surface: rgb(var(--md-sys-color-surface-container));
  --is-table-row-layer: transparent;
  background-color: transparent;
  transition: none;
}

.is-table-row-action::before {
  left: -2.5rem;
  width: calc(100% + 2.5rem);
  background-image:
    linear-gradient(to left, var(--is-table-row-layer) 0%, var(--is-table-row-layer) 80%, transparent 100%),
    linear-gradient(to left, var(--is-table-row-surface) 0%, var(--is-table-row-surface) 80%, transparent 100%);
  opacity: 1;
  z-index: 0;
  transition: none;
}

.is-table-row-action > * {
  position: relative;
  z-index: 1;
}

.group:hover .is-table-row-action {
  --is-table-row-layer: color-mix(in srgb, var(--md-sys-color-primary) 8%, transparent);
}

.group:focus-within .is-table-row-action,
.group:active .is-table-row-action {
  --is-table-row-layer: color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent);
}

@media (pointer: fine) {
  table.is-table-compact :deep(> :is(thead, tbody, tfoot) > tr > :is(th, td)) {
    padding: 6px 12px;
  }

  table.is-table-compact > tbody > tr > .is-table-row-action::before {
    left: -0.5rem;
    width: calc(100% + 0.5rem);
  }
}
</style>
