<script setup lang="ts">
import type { PropType } from 'vue'
import { Chip, ChipGroup } from '@southneuhof/loom-m3-vue'

const modelValue = defineModel()

const props = defineProps({
  items: {
    type: Array as PropType<Array<{ id: string; label: string }>>,
    required: true,
  },
  selection: {
    type: String as PropType<'optional' | 'required'>,
    required: true,
  },
})

function select(itemId: string) {
  if (modelValue.value === itemId && props.selection === 'optional') {
    modelValue.value = null
    return
  }
  modelValue.value = itemId
}
</script>

<template>
  <ChipGroup>
    <Chip
      v-for="item in props.items"
      :key="item.id"
      variant="filter"
      :selected="modelValue == item.id"
      @update:selected="select(item.id)"
    >
      {{ item.label }}
    </Chip>
  </ChipGroup>
</template>
