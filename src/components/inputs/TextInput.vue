<script setup lang="ts">
import { ref, useAttrs, watch } from 'vue'
import { TextField } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import type { TextInputConstraint, TextInputNativeAttributes, TextInputProps } from './textInput.types'

defineOptions({ inheritAttrs: false })

const props = defineProps<TextInputProps>()
const modelValue = defineModel<string | number | undefined>()
const emit = defineEmits<{
  (event: 'validation:touch'): void
  (event: 'validation:error', message: string | undefined): void
  (event: 'input', value: Event): void
  (event: 'change', value: Event): void
  (event: 'focus', value: FocusEvent): void
  (event: 'blur', value: FocusEvent): void
  (event: 'keydown', value: KeyboardEvent): void
  (event: 'keyup', value: KeyboardEvent): void
  (event: 'click', value: MouseEvent): void
}>()
const inputValue = ref(modelValue.value)
const attrs = useAttrs()
const defaultConstraints: readonly TextInputConstraint[] = ['decimal', 'text']
const numericConstraints = new Set<TextInputConstraint>(['number', 'integer', 'decimal'])
const constraintRegex: Record<TextInputConstraint, RegExp> = {
  number: /^[0-9\.]*$/,
  integer: /^[0-9]*$/,
  integerString: /^[0-9]*$/,
  decimal: /^[0-9\.]*$/,
  text: /^[a-zA-Z\s]*$/,
}

function checkInput(e: InputEvent) {
  const constraints = props.constraint ?? defaultConstraints
  if (constraints.length !== 1 || e.inputType !== 'insertText') return
  const constraint = constraints[0]
  if (constraint && e.data && !constraintRegex[constraint].test(e.data)) e.preventDefault()
}

watch(inputValue, () => {
  const constraints = props.constraint ?? defaultConstraints
  const constraint = constraints[0]
  if (constraints.length === 1 && constraint && numericConstraints.has(constraint)) {
    const value = inputValue.value == null ? '' : String(inputValue.value)
    if (value === '') {
      modelValue.value = undefined
      emit('validation:error', undefined)
      return
    }
    const valuePattern = constraint === 'integer' ? /^\d+$/ : /^(?:\d+(?:\.\d*)?|\.\d+)$/
    const numericValue = Number(value)
    if (!valuePattern.test(value) || !Number.isFinite(numericValue)) {
      emit('validation:error', 'Enter a valid number.')
      return
    }
    modelValue.value = numericValue
    emit('validation:error', undefined)
    return
  }
  modelValue.value = inputValue.value
}, { flush: 'sync' })

watch(modelValue, (value) => {
  const current = inputValue.value == null ? '' : String(inputValue.value)
  const next = value == null ? '' : String(value)
  if (current === next) return
  const constraints = props.constraint ?? defaultConstraints
  const constraint = constraints[0]
  if (typeof value === 'number' && current !== '' && constraints.length === 1 && constraint && numericConstraints.has(constraint) && Number(current) === value) return
  inputValue.value = value
})

function nativeAttributes() {
  return {
    ...Object.fromEntries(Object.entries(attrs).filter(([key]) => key.startsWith('data-') || key.startsWith('aria-'))),
    inputmode: props.inputmode,
    minlength: props.minlength,
    pattern: props.pattern,
    title: props.title,
    tabindex: props.tabindex,
    'aria-label': Reflect.get(props, 'ariaLabel'),
    'aria-labelledby': Reflect.get(props, 'ariaLabelledby'),
    'aria-details': Reflect.get(props, 'ariaDetails'),
    'aria-errormessage': Reflect.get(props, 'ariaErrormessage'),
    'aria-disabled': Reflect.get(props, 'ariaDisabled'),
    'aria-autocomplete': Reflect.get(props, 'ariaAutocomplete'),
    'aria-busy': Reflect.get(props, 'ariaBusy'),
    'aria-controls': Reflect.get(props, 'ariaControls'),
    'aria-current': Reflect.get(props, 'ariaCurrent'),
    'aria-expanded': Reflect.get(props, 'ariaExpanded'),
    'aria-haspopup': Reflect.get(props, 'ariaHaspopup'),
    'aria-live': Reflect.get(props, 'ariaLive'),
    'aria-atomic': Reflect.get(props, 'ariaAtomic'),
    'aria-relevant': Reflect.get(props, 'ariaRelevant'),
    'aria-owns': Reflect.get(props, 'ariaOwns'),
    'aria-roledescription': Reflect.get(props, 'ariaRoledescription'),
  }
}

function describedByAttribute(): TextInputNativeAttributes['aria-describedby'] {
  return Reflect.get(props, 'ariaDescribedby')
}

function invalidAttribute(): TextInputNativeAttributes['aria-invalid'] {
  return Reflect.get(props, 'ariaInvalid')
}

function requiredAttribute(): TextInputNativeAttributes['aria-required'] {
  return Reflect.get(props, 'ariaRequired')
}
</script>

<template>
  <BaseInput
    single-message
    :class="$attrs.class"
    :style="$attrs.style"
    :field="props.field"
    :label="props.label"
    :helper-message="props.helperMessage"
    :disabled="props.disabled"
    :error="props.error"
    :required="props.required"
    :id="props.id"
    :ariaDescribedby="describedByAttribute()"
    :ariaInvalid="invalidAttribute()"
    :ariaRequired="requiredAttribute()"
    @validation:touch="emit('validation:touch')"
  >
    <template #label v-if="$slots.label">
      <slot name="label"></slot>
    </template>
    <template #default="{ controlBindings: { disabled, required, ...controlBindings } }">
      <TextField
        v-bind="{ ...nativeAttributes(), ...controlBindings }"
        :model-value="inputValue == null ? '' : String(inputValue)"
        :type="props.type ?? 'text'"
        :error="Boolean(props.error) || controlBindings['aria-invalid'] === 'true' || controlBindings['aria-invalid'] === true"
        :disabled="disabled"
        :readonly="Boolean(props.readonly)"
        :required="required"
        :prefix="props.prefix || undefined"
        :suffix="props.suffix || undefined"
        :placeholder="props.placeholder"
        :name="props.name"
        :autocomplete="props.autocomplete"
        :max-length="props.maxlength != null ? Number(props.maxlength) : undefined"
        @update:model-value="(value) => (inputValue = value)"
        @beforeinput="(e: Event) => checkInput(e as InputEvent)"
        @input="emit('input', $event)"
        @change="emit('change', $event)"
        @focus="emit('focus', $event)"
        @blur="emit('blur', $event)"
        @keydown="emit('keydown', $event)"
        @keyup="emit('keyup', $event)"
        @click="emit('click', $event)"
      >
        <template v-if="props.icon" #leading>
          <Icon :name="(props.icon as any)" />
        </template>
        <template v-if="$slots.action" #trailing>
          <slot name="action" />
        </template>
      </TextField>
    </template>
  </BaseInput>
</template>
