<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TQuery extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed } from 'vue'
import type { TreeTableContentProps, TableSlots, TreeTableEvents, TreeRowScope } from './contracts'
import type { ResolvedDisplayField } from '../../display/resolveDisplay'
import TableContent from './TableContent.vue'
import { buildTreeTableIndex, useTreeTableState } from './useTreeTableState'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<TreeTableContentProps<TRecord, TQuery, TContext>>(), { pagination: false })
const emit = defineEmits<TreeTableEvents<TRecord>>()
const slots = defineSlots<TableSlots<TRecord, TQuery, TreeRowScope<TRecord>, ResolvedDisplayField<TRecord, TContext>>>()
const state = useTreeTableState(props)

const treeIndex = computed(() => buildTreeTableIndex(props.records, props.rowKey, props.children))
const hierarchy = computed(() => ({
  children: treeIndex.value.childrenFor,
  keyFor: treeIndex.value.keyFor,
  parentKeys: treeIndex.value.parentKeys,
  treeColumn: props.treeColumn,
  expandedKeys: state.expandedKeys.value,
  onExpandedKeysChange: updateExpandedKeys,
}))
function updateExpandedKeys(keys: readonly string[]) {
  emit('update:expandedKeys', state.setExpandedKeys(keys))
}
const expandAll = () => updateExpandedKeys([...state.expandedKeys.value, ...treeIndex.value.branchKeys])
const collapseAll = () => updateExpandedKeys([])
const reveal = (keys: readonly string[]) => updateExpandedKeys([...state.expandedKeys.value, ...keys.flatMap(treeIndex.value.ancestorsFor)])

const content = computed(() => {
  const { children: _children, treeColumn: _column, expandedKeys: _expanded, defaultExpandedKeys: _default, ...presentation } = props
  return { ...presentation, rowKey: treeIndex.value.keyFor, hierarchy: hierarchy.value }
})

defineExpose({ expandAll, collapseAll, reveal })
</script>

<template>
  <TableContent
    v-bind="content"
    @update:query="emit('update:query', $event)"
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
