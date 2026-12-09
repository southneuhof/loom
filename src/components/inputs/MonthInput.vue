<script setup lang="ts">
import Datepicker from '@vuepic/vue-datepicker'
import BaseInput from './BaseInput.vue'
import { parseLocalDate, serializeLocalDate } from './dateInput.utils'
import DatepickerControlInput from './DatepickerControlInput.vue'
import DatepickerInputIcon from './DatepickerInputIcon.vue'
import { useFrameworkUi } from '../../adapters/projectAdapters'
import { commonProps } from './commonprops'
import { ref, watch } from 'vue'
import { datepickerInputBindings, datepickerPopupClass, datepickerPopupConfig, datepickerTeleportProp, useDatepickerBlur } from './datepickerPopup'

const props = defineProps({
  locale: {
    type: String,
    default: 'id-ID',
  },
  inline: {
    type: Boolean,
    default: false,
  },
  defaultToCurrent: {
    type: Boolean,
    default: false,
  },
  placeholder: {
    type: String,
  },
  minDate: {
    type: String,
  },
  teleport: {
    ...datepickerTeleportProp,
  },
  ...commonProps,
})

const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const modelValue = defineModel<string | null>()

type Month = { month: number | string; year: number | string }

function monthOf(date: Date | undefined): Month | null {
  return date ? { month: date.getMonth(), year: date.getFullYear() } : null
}

const internalValue = ref<Month | null>(monthOf(props.defaultToCurrent ? new Date() : parseLocalDate(modelValue.value)))
const { markModelUpdated, handleBlur } = useDatepickerBlur(() => emit('validation:touch'))

watch(internalValue, (month) => {
  const date = month ? new Date(2000, 0, 1) : undefined
  if (date && month) date.setFullYear(Number(month.year), Number(month.month), 1)
  const value = serializeLocalDate(date) ?? null
  if (modelValue.value !== value) modelValue.value = value
}, { immediate: props.defaultToCurrent })

watch(modelValue, (value) => {
  const month = monthOf(parseLocalDate(value))
  if (month && Number(internalValue.value?.month) === month.month && Number(internalValue.value?.year) === month.year) return
  internalValue.value = month
})

function displayFormatter(date: Date) {
  return date.toLocaleDateString(props.locale, { year: 'numeric', month: 'long' })
}
</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <Datepicker
      v-model="internalValue"
      :disabled="controlBindings.disabled"
      :required="controlBindings.required"
      :min-date="props.minDate"
      :placeholder="props.placeholder"
      month-picker
      :inline="inline"
      :format="displayFormatter"
      :dark="useFrameworkUi().colorPreference().value === 'dark'"
      :teleport="teleport"
      :config="datepickerPopupConfig"
      :class="datepickerPopupClass"
      @focusout.stop
      @update:model-value="markModelUpdated"
      @blur="handleBlur"
    >
      <template #dp-input="picker">
        <DatepickerControlInput
          :control-bindings="controlBindings"
          v-bind="datepickerInputBindings(picker)"
          input-mode="none"
          :placeholder="props.placeholder"
        />
      </template>
      <template #input-icon><DatepickerInputIcon /></template>
    </Datepicker>
  </BaseInput>
</template>
