<script setup lang="ts">
import type { PropType } from 'vue'
import { ref, useAttrs, watch } from 'vue'
import { Textarea } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { commonProps } from './commonprops'
import type { TextareaInputConstraint, TextareaInputModelValue } from './textareaInput.types'

const props = defineProps({
  constraint: {
    type: Array as PropType<readonly TextareaInputConstraint[]>,
    default: ['text', 'number'],
  },
  placeholder: {
    type: String,
    default: '',
  },
  rows: {
    type: Number,
    default: 3,
  },
  ...commonProps,
})

defineOptions({ inheritAttrs: false })

const modelValue = defineModel<TextareaInputModelValue<readonly TextareaInputConstraint[]>>()
const inputValue = ref<string | number | undefined>(modelValue.value)
const emit = defineEmits<{
  (event: 'validation:touch'): void
  (event: 'validation:error', message: string | undefined): void
}>()
const attrs = useAttrs()
const constraintRegex = {
  number: /^[0-9]*$/,
  text: /^[a-zA-Z\s]*$/,
}

function checkInput(e: InputEvent) {
  if (props.constraint.length !== 1 || e.inputType !== 'insertText') return
  e.data && !constraintRegex[props.constraint[0]].test(e.data) ? e.preventDefault() : null
}

watch(inputValue, (value) => {
  if (props.constraint[0] === 'number' && props.constraint.length === 1) {
    const text = value == null ? '' : String(value)
    if (text === '') {
      modelValue.value = undefined
      emit('validation:error', undefined)
      return
    }
    const numericValue = Number(text)
    if (!/^\d+$/.test(text) || !Number.isFinite(numericValue)) {
      emit('validation:error', 'Enter a valid number.')
      return
    }
    modelValue.value = numericValue
    emit('validation:error', undefined)
    return
  }
  modelValue.value = value === undefined ? undefined : String(value)
}, { flush: 'sync' })

watch(
  () => modelValue.value,
  (newValue) => {
    const current = inputValue.value == null ? '' : String(inputValue.value)
    const next = newValue == null ? '' : String(newValue)
    if (current === next) return
    if (props.constraint[0] === 'number' && props.constraint.length === 1 && typeof newValue === 'number' && current !== '' && Number(current) === newValue) return
    inputValue.value = newValue
  },
  { immediate: true }
)

function nativeAttributes(): Record<string, unknown> {
  const {
    class: _class,
    style: _style,
    id: _id,
    'aria-describedby': _describedBy,
    'aria-invalid': _invalid,
    'aria-required': _required,
    maxlength,
    maxLength = maxlength,
    ...native
  } = attrs
  return { ...native, maxLength: maxLength != null ? Number(maxLength) : undefined }
}
</script>

<template>
  <BaseInput
    single-message
    :class="attrs.class as string"
    :style="attrs.style as string"
    :field="props.field"
    :label="props.label"
    :helper-message="props.helperMessage"
    :disabled="props.disabled"
    :error="props.error"
    :required="props.required"
    :id="attrs.id as string | undefined"
    :ariaDescribedby="attrs['aria-describedby'] as string | undefined"
    :ariaInvalid="attrs['aria-invalid'] as string | boolean | undefined"
    :ariaRequired="attrs['aria-required'] as string | boolean | undefined"
    v-slot="{ controlBindings: { disabled, required, ...controlBindings } }"
    @validation:touch="emit('validation:touch')"
  >
    <Textarea
      v-bind="{ ...nativeAttributes(), ...controlBindings }"
      :model-value="inputValue == null ? '' : String(inputValue)"
      :rows="rows"
      :placeholder="placeholder"
      :error="Boolean(error)"
      :disabled="disabled"
      :required="required"
      @update:model-value="(value) => (inputValue = value)"
      @beforeinput="(e: Event) => checkInput(e as InputEvent)"
    >
      <template v-if="$slots.action" #trailing>
        <slot name="action" />
      </template>
    </Textarea>
  </BaseInput>
</template>
