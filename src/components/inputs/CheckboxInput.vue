<script setup lang="ts">
import { computed, watch } from 'vue'
import { Checkbox as M3Checkbox } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { fieldAttrs, nativeAttrs } from './fieldAttrs'
import { commonProps, type TouchValidationEvents } from './commonprops'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  onToggle: { type: Function, default: () => {} },
  onActive: { type: Function, default: () => {} },
  onDeactive: { type: Function, default: () => {} },
  description: { type: String, default: '' },
  checked: Boolean,
  static: Boolean,
  ...commonProps,
})
const emit = defineEmits<TouchValidationEvents>()
const modelValue = defineModel<boolean | 'Y' | 'N'>()
if (modelValue.value === 'Y' || modelValue.value === 'N') modelValue.value = modelValue.value === 'Y'
if (props.static) watch(() => props.checked, (checked) => { modelValue.value = checked }, { immediate: true })
const isChecked = computed(() => Boolean(props.checked || modelValue.value === true || modelValue.value === 'Y'))

function setChecked(value: boolean | 'indeterminate') {
  if (props.disabled || typeof value !== 'boolean') return
  modelValue.value = value
  props.onToggle(value)
  ;(value ? props.onActive : props.onDeactive)()
}
</script>

<template>
  <BaseInput v-bind="fieldAttrs(props, $attrs)" v-slot="{ controlBindings }" @validation:touch="emit('validation:touch')">
    <div class="flex w-fit items-center gap-2" @click.stop>
      <M3Checkbox v-bind="nativeAttrs($attrs, controlBindings)" :model-value="isChecked"
        :label="props.label ? undefined : props.description" :error="Boolean(error)" @update:model-value="setChecked" />
      <span v-if="props.label && props.description" class="text-sm text-on-surface-variant">{{ props.description }}</span>
    </div>
  </BaseInput>
</template>
