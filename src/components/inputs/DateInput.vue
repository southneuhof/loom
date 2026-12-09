<script setup lang="ts">
import { DatePicker } from '@southneuhof/loom-m3-vue'
import { isValid, lightFormat, parseISO } from 'date-fns'
import { computed, type PropType } from 'vue'
import BaseInput from './BaseInput.vue'
import TimeInput from './TimeInput.vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { commonProps } from './commonprops'
import { datepickerTeleportProp } from './datepickerPopup'

const props = defineProps({
  placeholder: String,
  locale: String,
  inline: Boolean,
  withTimePicker: Boolean,
  defaultToCurrent: Boolean,
  minDate: Object as PropType<Date>,
  teleport: datepickerTeleportProp,
  ...commonProps,
})

const emit = defineEmits<{
  'validation:touch': []
  'validation:error': [message: string | undefined]
}>()
const modelValue = defineModel<string | null | undefined>()
const uiDefaults = useFrameworkUiDefaults()
const locale = computed(() => props.locale ?? uiDefaults.locale)
const format = props.withTimePicker ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd'

if (props.defaultToCurrent && !modelValue.value) modelValue.value = lightFormat(new Date(), format)

const modelDate = computed(() => {
  if (!modelValue.value) return undefined
  const parsed = parseISO(modelValue.value)
  const date = isValid(parsed) ? parsed : new Date(modelValue.value)
  return isValid(date) ? date : undefined
})
const dateValue = computed(() => modelDate.value && lightFormat(modelDate.value, 'yyyy-MM-dd'))
const timeValue = computed(() => modelDate.value && lightFormat(modelDate.value, 'HH:mm:ss'))
const minimumDate = computed(() => props.minDate && isValid(props.minDate)
  ? lightFormat(props.minDate, 'yyyy-MM-dd')
  : undefined)
const displayValue = computed(() => modelDate.value?.toLocaleDateString(locale.value, {
  weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
}))

function updateDate(date: string | undefined) {
  modelValue.value = date
    ? props.withTimePicker ? `${date} ${timeValue.value ?? '00:00:00'}` : date
    : null
}

function updateTime(time: string | undefined) {
  if (dateValue.value && time) modelValue.value = `${dateValue.value} ${time}`
}

function reportDateValidity(invalid: boolean) {
  emit('validation:error', invalid ? 'Enter a valid date.' : undefined)
}
</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <div class="grid gap-3" @focusout.stop>
      <DatePicker
        v-bind="{ ...controlBindings, ...(label ? { 'aria-label': label } : {}) }"
        :model-value="dateValue"
        :mode="inline ? 'inline' : 'docked'"
        :confirm-docked="false"
        :locale="locale"
        :placeholder="placeholder"
        :min-value="minimumDate"
        :display-value="displayValue"
        :error="Boolean(error)"
        :teleport="teleport"
        @update:model-value="updateDate"
        @invalid="reportDateValidity"
        @blur="emit('validation:touch')"
      />
      <TimeInput
        v-if="withTimePicker && dateValue"
        :model-value="timeValue"
        :disabled="controlBindings.disabled"
        :locale="locale"
        :teleport="teleport"
        label="Time"
        @update:model-value="updateTime"
        @validation:touch="emit('validation:touch')"
      />
    </div>
  </BaseInput>
</template>
