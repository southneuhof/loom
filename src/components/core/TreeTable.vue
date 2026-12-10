<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed, getCurrentInstance, onBeforeUpdate, ref, useSlots } from 'vue'
import type { CollectionSlotProps, RowReorderPayload, TreeRowContext, TreeTableProps } from './contracts'
import type { QueryValues } from '../../query/contracts'
import type { SubmitError } from '../../contracts'
import type { ResolvedDisplayField } from '../../display/resolveDisplay'
import { useCollection } from './useCollection'
import TreeTableContent from './TreeTableContent.vue'

const props = withDefaults(defineProps<TreeTableProps<TRecord, TQuery, TContext>>(), {
  searchParameters: () => ({}),
  pagination: false,
  pageSizeOptions: () => [10, 25, 50, 100],
  defaultPageSize: 10,
  minColumnWidth: 96,
  maxColumnWidth: 360,
})

const instance = getCurrentInstance()
const hasControlledExpansion = ref(hasVnodeProp('expandedKeys', 'expanded-keys'))
const hasDefaultExpansion = ref(hasVnodeProp('defaultExpandedKeys', 'default-expanded-keys'))
const emit = defineEmits<{
  (event: 'update:expandedKeys', keys: string[]): void
  (event: 'update:query', query: QueryValues): void
  (event: 'update:visibleColumns', columns: string[]): void
  (event: 'update:columnSizing', sizes: Record<string, number>): void
  (event: 'row-click', record: TRecord, index: number): void
  (event: 'row-reorder', payload: RowReorderPayload<TRecord>): void
}>()

type TreeRowScope = { record: TRecord; index: number; tree: TreeRowContext }
type TreeCellScope = TreeRowScope & { value: unknown; field: ResolvedDisplayField<TRecord, TContext> }

defineSlots<{
  collection?: (scope: CollectionSlotProps<TRecord, TQuery>) => unknown
  loading?: () => unknown
  error?: (scope: { error?: SubmitError }) => unknown
  empty?: () => unknown
  'row-prefix'?: (scope: TreeRowScope) => unknown
  'row-actions'?: (scope: TreeRowScope) => unknown
  'pagination-summary'?: (scope: { start: number; end: number; total?: number; query: QueryValues }) => unknown
  'page-size-control'?: (scope: { options: number[]; limit: number; setPageSize: (value: unknown) => void }) => unknown
  [name: `cell:${string}`]: (scope: TreeCellScope) => unknown
}>()

const slots = useSlots()
const collection = useCollection<TRecord, TQuery>(() => props, {
  onUpdateQuery: (value) => emit('update:query', value),
  queryControlled: hasQueryProp,
  surface: 'TreeTable',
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

onBeforeUpdate(() => {
  hasControlledExpansion.value = hasVnodeProp('expandedKeys', 'expanded-keys')
  hasDefaultExpansion.value = hasVnodeProp('defaultExpandedKeys', 'default-expanded-keys')
})

const contentRef = ref<{ expandAll: () => void; collapseAll: () => void; reveal: (keys: readonly string[]) => void }>()
const treeContent = computed(() => {
  const { expandedKeys, defaultExpandedKeys, ...presentation } = content.value
  return {
    ...presentation,
    ...(hasControlledExpansion.value ? { expandedKeys } : {}),
    ...(hasDefaultExpansion.value ? { defaultExpandedKeys } : {}),
  }
})

defineExpose({
  refresh: collection.refresh,
  query: collection.query,
  updateQuery: collection.updateQuery,
  replaceQuery: collection.replaceQuery,
  expandAll: () => contentRef.value?.expandAll(),
  collapseAll: () => contentRef.value?.collapseAll(),
  reveal: (keys: readonly string[]) => contentRef.value?.reveal(keys),
})

function hasQueryProp(): boolean {
  const vnodeProps = instance?.vnode.props ?? {}
  return Object.hasOwn(vnodeProps, 'query') || Object.hasOwn(vnodeProps, 'query-value')
}

function hasVnodeProp(camel: string, kebab: string): boolean {
  const vnodeProps = instance?.vnode.props ?? {}
  return Object.hasOwn(vnodeProps, camel) || Object.hasOwn(vnodeProps, kebab)
}
</script>

<template>
  <TreeTableContent
    ref="contentRef"
    v-bind="treeContent"
    @update:expanded-keys="emit('update:expandedKeys', $event)"
    @update:query="collection.updateQuery"
    @update:visible-columns="emit('update:visibleColumns', $event)"
    @update:column-sizing="emit('update:columnSizing', $event)"
    @row-click="(record, index) => emit('row-click', record, index)"
    @row-reorder="emit('row-reorder', $event)"
  >
    <template v-for="name in Object.keys(slots)" :key="name" #[name]="scope">
      <slot :name="name" v-bind="scope ?? {}" />
    </template>
  </TreeTableContent>
</template>
