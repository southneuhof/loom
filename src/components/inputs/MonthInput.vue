<script setup lang="ts">
import { computed } from 'vue'
import BaseInput from './BaseInput.vue'
import DatepickerControlInput from './DatepickerControlInput.vue'
import { periodProps } from './datepickerPopup'
import { parseLocalDate, serializeLocalDate } from './dateInput.utils'

const props = defineProps({ ...periodProps, minDate: String })
const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const modelValue = defineModel<string | null>()

type Month = { month: number | string; year: number | string }

if (props.defaultToCurrent) {
  const today = new Date()
  today.setDate(1)
  modelValue.value = serializeLocalDate(today)
}

const internalValue = computed<Month | null>({
  get() {
    const date = parseLocalDate(modelValue.value)
    return date ? { month: date.getMonth(), year: date.getFullYear() } : null
  },
  set(month) {
    const date = month ? new Date(2000, 0, 1) : undefined
    if (date && month) date.setFullYear(Number(month.year), Number(month.month), 1)
    modelValue.value = serializeLocalDate(date) ?? null
  },
})
</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <DatepickerControlInput v-model="internalValue" period="month" :bindings="controlBindings"
      :inline="inline" :locale="locale" :placeholder="placeholder" :teleport="teleport"
      :min-date="minDate" @validation:touch="emit('validation:touch')" />
  </BaseInput>
</template>
