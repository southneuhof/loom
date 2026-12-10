<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed, getCurrentInstance, useSlots } from 'vue'
import type { CollectionSlotProps, RowReorderPayload, TableProps } from './contracts'
import type { QueryValues } from '../../query/contracts'
import type { SubmitError } from '../../contracts'
import { useCollection } from './useCollection'
import TableContent from './TableContent.vue'

const props = withDefaults(defineProps<TableProps<TRecord, TQuery, TContext>>(), {
  searchParameters: () => ({}),
  pagination: 'auto',
  pageSizeOptions: () => [10, 25, 50, 100],
  defaultPageSize: 10,
  minColumnWidth: 96,
  maxColumnWidth: 360,
})

const instance = getCurrentInstance()

const emit = defineEmits<{
  (event: 'update:query', query: QueryValues): void
  (event: 'update:visibleColumns', columns: string[]): void
  (event: 'update:columnSizing', sizes: Record<string, number>): void
  (event: 'row-click', record: TRecord, index: number): void
  (event: 'row-reorder', payload: RowReorderPayload<TRecord>): void
}>()

defineSlots<{
  collection?: (props: CollectionSlotProps<TRecord, TQuery>) => unknown
  loading?: () => unknown
  error?: (scope: { error?: SubmitError }) => unknown
  empty?: () => unknown
  'row-prefix'?: (scope: { record: TRecord; index: number }) => unknown
  'row-actions'?: (scope: { record: TRecord; index: number }) => unknown
  'pagination-summary'?: (scope: { start: number; end: number; total?: number; query: QueryValues }) => unknown
  'page-size-control'?: (scope: { options: number[]; limit: number; setPageSize: (value: unknown) => void }) => unknown
  [name: `cell:${string}`]: (scope: { record: TRecord; index: number; value: unknown; field: unknown }) => unknown
}>()
const slots = useSlots()
const collection = useCollection<TRecord, TQuery>(() => props, {
  onUpdateQuery: (value) => emit('update:query', value),
  queryControlled: hasQueryProp,
  surface: 'Table',
})
const content = computed(() => {
  const { data: _data, load: _load, resource: _resource, sourceGuard: _guard, searchParameters: _parameters, ...presentation } = props
  return {
    ...presentation,
    records: collection.records.value,
    resultContext: collection.context.value,
    meta: collection.meta.value,
    loading: collection.loading.value,
    error: collection.error.value,
    empty: collection.empty.value,
    query: collection.query.value,
    refresh: collection.refresh,
    updateQuery: collection.updateQuery,
  }
})

defineExpose({
  refresh: collection.refresh,
  query: collection.query,
  context: collection.context,
  loading: collection.loading,
  error: collection.error,
  updateQuery: collection.updateQuery,
  replaceQuery: collection.replaceQuery,
  readReady: computed(() => !collection.loading.value && !collection.error.value),
})

function hasQueryProp(): boolean {
  const vnodeProps = instance?.vnode.props ?? {}
  return Object.hasOwn(vnodeProps, 'query') || Object.hasOwn(vnodeProps, 'query-value')
}
</script>

<template>
  <TableContent
    v-bind="content"
    @update:query="collection.updateQuery"
    @update:visible-columns="emit('update:visibleColumns', $event)"
    @update:column-sizing="emit('update:columnSizing', $event)"
    @row-click="(record, index) => emit('row-click', record, index)"
    @row-reorder="emit('row-reorder', $event)"
  >
    <template v-for="name in Object.keys(slots)" :key="name" #[name]="scope">
      <slot :name="name" v-bind="scope ?? {}" />
    </template>
  </TableContent>
</template>
