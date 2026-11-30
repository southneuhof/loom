<script setup lang="ts">
import type { PropType } from 'vue'
import { IconButton } from '@southneuhof/loom-m3-vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import SelectInput from '../inputs/SelectInput.vue'
import type { SelectModelValue } from '../inputs/selectInput.types'

const emit = defineEmits(['update:modelValue'])
const props = defineProps({
  dataInfo: {
    type: Object as PropType<{ total: number; totalPage: number; length: number }>,
    required: true,
  },
  disableLengthControl: {
    type: Boolean,
    required: false,
    default: false,
  },
  limitSet: {
    type: Array as PropType<number[]>,
    required: true,
  },
})

const modelValue = defineModel<{ page: number; limit: number }>({ required: true })

function setLimit(value: SelectModelValue | undefined) {
  if (typeof value === 'string' && value !== '') modelValue.value.limit = Number(value)
}
</script>

<template>
  <div class="flex flex-col flex-wrap items-center justify-between gap-4 sm:flex-row">
    <div class="flex flex-row gap-2">
      <IconButton variant="tonal" ariaLabel="First page" :disabled="modelValue.page <= 1" @click="() => (modelValue.page = 1)"><Icon size="base" name="arrow-left-double" /></IconButton>
      <IconButton variant="tonal" ariaLabel="Previous page" :disabled="modelValue.page <= 1" @click="() => modelValue.page--"><Icon size="base" name="arrow-left-s" /></IconButton>
      <div class="flex aspect-square w-9 items-center justify-center rounded-full px-2 text-sm">{{ modelValue.page }}</div>
      <IconButton variant="tonal" ariaLabel="Next page" :disabled="modelValue.page >= dataInfo.totalPage" @click="() => modelValue.page++"><Icon size="base" name="arrow-right-s" /></IconButton>
      <IconButton variant="tonal" ariaLabel="Last page" :disabled="modelValue.page >= dataInfo.totalPage" @click="() => (modelValue.page = dataInfo.totalPage)"><Icon size="base" name="arrow-right-double" /></IconButton>
    </div>
    <div v-if="!$slots['pagination-lengthControl']" class="flex flex-row items-center gap-4 text-sm">
      <SelectInput
        :model-value="String(modelValue.limit)"
        :data="limitSet.map((item) => ({ id: String(item), name: String(item) }))"
        :searchable="false"
        :clearable="false"
        v-bind="{ 'aria-label': 'Rows per page' }"
        class="min-w-22 w-auto"
        @update:model-value="setLimit"
      />
      <div class="text-muted">Menampilkan {{ dataInfo.length }} dari {{ dataInfo.total }} data</div>
    </div>
    <slot v-else name="pagination-lengthControl"></slot>
  </div>
</template>
