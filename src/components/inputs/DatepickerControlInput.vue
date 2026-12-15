<script setup lang="ts" generic="T extends ModelValue | undefined">
import { ref } from 'vue'
import Datepicker, { type ModelValue } from '@vuepic/vue-datepicker'
import { useFrameworkUi } from '../../adapters/projectAdapters'
import type { BaseInputControlBindings } from '../../forms/contracts'

const props = defineProps<{
  bindings: BaseInputControlBindings
  period: 'month' | 'year'
  locale: string
  inline: boolean
  minDate?: string
  placeholder?: string
  teleport: boolean | string | HTMLElement
}>()
const model = defineModel<T>({ required: true })
const emit = defineEmits<{ 'validation:touch': []; open: [] }>()
const ui = useFrameworkUi()
const focused = ref(false)
const updated = ref(false)

function display(date: Date) {
  return date.toLocaleDateString(props.locale, { year: 'numeric', month: props.period === 'month' ? 'long' : undefined })
}

function blur() {
  if (!updated.value) emit('validation:touch')
  updated.value = false
}
</script>

<template>
  <Datepicker
    v-model="model"
    :month-picker="period === 'month'" :year-picker="period === 'year'"
    :disabled="bindings.disabled" :required="bindings.required"
    :placeholder="placeholder" :inline="inline" :min-date="minDate"
    :format="display" :dark="ui.colorPreference().value === 'dark'"
    :teleport="teleport" :config="{ allowPreventDefault: false, allowStopPropagation: true }"
    class="pointer-events-auto"
    @open="emit('open')" @focusout.stop @update:model-value="updated = true" @blur="blur"
  >
    <template #dp-input="picker">
      <input v-bind="bindings" data-test-id="dp-input" :value="picker.value" :placeholder="placeholder"
        inputmode="none" readonly autocomplete="off"
        class="dp__input dp__input_icon_pad dp__input_readonly dp__input_reg"
        :class="{ dp__pointer: !bindings.disabled, dp__disabled: bindings.disabled, dp__input_focus: focused || picker.isMenuOpen }"
        @input="picker.onInput" @keydown="picker.onKeypress" @paste="picker.onPaste"
        @focus="focused = true; picker.onFocus()" @blur="focused = false; picker.onBlur()" />
    </template>
    <template #input-icon>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" role="img" aria-label="Calendar icon" class="dp__icon dp__input_icons">
        <path d="M29.333 8c0-2.208-1.792-4-4-4h-18.667c-2.208 0-4 1.792-4 4v18.667c0 2.208 1.792 4 4 4h18.667c2.208 0 4-1.792 4-4v-18.667zM26.667 8v18.667c0 .736-.597 1.333-1.333 1.333 0 0-18.667 0-18.667 0-.736 0-1.333-.597-1.333-1.333 0 0 0-18.667 0-18.667 0-.736.597-1.333 1.333-1.333 0 0 18.667 0 18.667 0 .736 0 1.333.597 1.333 1.333z" />
        <path d="M20 2.667v5.333c0 .736.597 1.333 1.333 1.333s1.333-.597 1.333-1.333v-5.333c0-.736-.597-1.333-1.333-1.333s-1.333.597-1.333 1.333z" />
        <path d="M9.333 2.667v5.333c0 .736.597 1.333 1.333 1.333s1.333-.597 1.333-1.333v-5.333c0-.736-.597-1.333-1.333-1.333s-1.333.597-1.333 1.333z" />
        <path d="M4 14.667h24c.736 0 1.333-.597 1.333-1.333s-.597-1.333-1.333-1.333h-24c-.736 0-1.333.597-1.333 1.333s.597 1.333 1.333 1.333z" />
      </svg>
    </template>
  </Datepicker>
</template>
