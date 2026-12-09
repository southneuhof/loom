<script setup lang="ts">
import { DateRangePicker } from '@southneuhof/loom-m3-vue'
import { isValid, lightFormat, parseISO } from 'date-fns'
import { computed, type PropType } from 'vue'
import BaseInput from './BaseInput.vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { commonProps } from './commonprops'
import { datepickerTeleportProp } from './datepickerPopup'

const props = defineProps({
  placeholder: String,
  locale: String,
  unit: { type: String as PropType<'arbitrary' | 'week'>, default: 'arbitrary' },
  inline: Boolean,
  teleport: datepickerTeleportProp,
  ...commonProps,
})

const emit = defineEmits<{
  'validation:touch': []
  'validation:error': [message: string | undefined]
}>()
const modelValue = defineModel<string[]>()
const uiDefaults = useFrameworkUiDefaults()
const locale = computed(() => props.locale ?? uiDefaults.locale)

function localDate(value: string | undefined): Date | undefined {
  if (!value) return undefined
  const parsed = parseISO(value)
  const date = isValid(parsed) ? parsed : new Date(value)
  return isValid(date) ? date : undefined
}

const dates = computed(() => {
  const start = localDate(modelValue.value?.at(0))
  const end = localDate(modelValue.value?.at(1))
  return start && end ? { start, end } : undefined
})
const range = computed<[string, string] | undefined>(() => dates.value && [
  lightFormat(dates.value.start, 'yyyy-MM-dd'),
  lightFormat(dates.value.end, 'yyyy-MM-dd'),
])
const displayValue = computed(() => {
  if (!dates.value) return undefined
  const formatter = new Intl.DateTimeFormat(locale.value, {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  })
  return `${formatter.format(dates.value.start)} - ${formatter.format(dates.value.end)}`
})

function updateRange(value: [string, string] | undefined) {
  modelValue.value = value ?? []
}

function reportRangeValidity(invalid: boolean) {
  emit('validation:error', invalid ? 'Enter a valid date range.' : undefined)
}
</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <div @focusout.stop>
      <DateRangePicker
        v-bind="{ ...controlBindings, ...(label ? { 'aria-label': label } : {}) }"
        :model-value="range"
        :mode="inline ? 'inline' : 'docked'"
        :unit="unit"
        :locale="locale"
        :placeholder="placeholder"
        :display-value="displayValue"
        :error="Boolean(error)"
        :teleport="teleport"
        @update:model-value="updateRange"
        @invalid="reportRangeValidity"
        @blur="emit('validation:touch')"
      />
    </div>
  </BaseInput>
</template>
