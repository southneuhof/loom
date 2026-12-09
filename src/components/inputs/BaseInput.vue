<script setup lang="ts">
import { normalizeClass, ref } from 'vue'
import { twMerge } from 'tailwind-merge'
import { useFieldAttrs } from './useFieldAttrs'
import type { BaseInputControlBindings } from '../../contracts/formControlBindings'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  error: {
    type: String,
    required: false,
    default: '',
  },
  label: {
    type: String,
    required: false,
    default: '',
  },
  helperMessage: {
    type: String,
    required: false,
    default: '',
  },
  id: {
    type: String,
    required: false,
    default: undefined,
  },
  ariaDescribedby: {
    type: String,
    required: false,
    default: undefined,
  },
  ariaInvalid: {
    type: [Boolean, String],
    required: false,
    default: undefined,
  },
  ariaRequired: {
    type: [Boolean, String],
    required: false,
    default: undefined,
  },
  groupLabel: Boolean,
  disabled: Boolean,
  required: Boolean,
})
const emit = defineEmits<{ (event: 'validation:touch'): void }>()
defineSlots<{
  default(props: { controlBindings: BaseInputControlBindings }): unknown
  label(): unknown
}>()

const containerRef = ref<HTMLElement | null>(null)
const { wrapperAttrs, controlBindings, helperId, errorId } = useFieldAttrs(props)

function onFocusOut(event: FocusEvent) {
  const relatedTarget = event.relatedTarget as Node | null
  const container = containerRef.value
  if (container && relatedTarget && container.contains(relatedTarget)) return
  emit('validation:touch')
}
</script>

<template>
  <div v-bind="wrapperAttrs()" ref="containerRef" @focusout="onFocusOut" :class="twMerge('flex flex-col gap-2', normalizeClass($attrs.class))">
    <div v-if="props.label || $slots.label">
      <component
        :is="groupLabel ? 'span' : 'label'"
        :id="groupLabel ? `${controlBindings().id}-label` : undefined"
        :for="groupLabel ? undefined : controlBindings().id"
        class="text-sm font-medium leading-5 text-on-surface"
      >
        <template v-if="!$slots.label">
          {{ props.label }}
          <span v-if="required" class="text-error" aria-hidden="true">*</span>
        </template>
        <slot v-else name="label"></slot>
      </component>
    </div>
    <slot :control-bindings="controlBindings()"></slot>
    <p v-if="props.helperMessage" :id="helperId" class="text-sm text-on-surface/67">{{ props.helperMessage }}</p>
    <p v-if="props.error" :id="errorId" role="alert" class="text-sm leading-5 text-error">{{ props.error }}</p>
  </div>
</template>
