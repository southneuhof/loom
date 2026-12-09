<script setup lang="ts">
import { useAttrs, type PropType } from 'vue'
import { Switch as M3Switch } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'

const props = defineProps({
  onToggle: {
    type: Function as PropType<(value: boolean) => void>,
    required: false,
    default: () => {},
  },
  onActive: {
    type: Function,
    required: false,
    default: () => {},
  },
  onDeactive: {
    type: Function,
    required: false,
    default: () => {},
  },
  label: {
    type: String,
  },
  description: {
    type: String,
    required: false,
    default: '',
  },
  disabled: {
    type: Boolean,
    required: false,
    default: false,
  },
  field: { type: String, default: '' },
  helperMessage: { type: String, default: '' },
  error: { type: String, default: '' },
  required: { type: Boolean, default: false },
})

defineOptions({ inheritAttrs: false })

const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const modelValue = defineModel<boolean>({ default: false })
const attrs = useAttrs()

function setChecked(nextValue: boolean) {
  if (props.disabled) return
  modelValue.value = nextValue
  props.onToggle(nextValue)
  if (nextValue) props.onActive()
  else props.onDeactive()
}

function nativeAttributes(): Record<string, unknown> {
  const attributes = Object.fromEntries(Object.entries(attrs).filter(([key]) => (
    key !== 'class'
    && key !== 'style'
    && key !== 'id'
    && key !== 'aria-describedby'
    && key !== 'aria-invalid'
    && key !== 'aria-required'
  )))
  return attributes
}
</script>

<template>
  <BaseInput
    :class="attrs.class as string"
    :style="attrs.style as string"
    :field="props.field"
    :label="props.label"
    :id="attrs.id as string | undefined"
    :ariaDescribedby="attrs['aria-describedby'] as string | undefined"
    :ariaInvalid="attrs['aria-invalid'] as string | boolean | undefined"
    :ariaRequired="attrs['aria-required'] as string | boolean | undefined"
    :helper-message="props.helperMessage"
    :error="props.error"
    :disabled="props.disabled"
    :required="props.required"
    v-slot="{ controlBindings }"
    @validation:touch="emit('validation:touch')"
  >
    <div class="flex items-center gap-2">
      <M3Switch
        v-bind="{ ...nativeAttributes(), ...controlBindings }"
        :model-value="modelValue"
        :label="props.label ? undefined : props.description"
        @update:model-value="setChecked"
      />
      <span v-if="props.label && props.description" class="text-sm text-on-surface-variant">{{ props.description }}</span>
    </div>
  </BaseInput>
</template>
