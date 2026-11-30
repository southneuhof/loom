<script setup lang="ts">
import { ref, useAttrs, watch } from 'vue'
import { Checkbox as M3Checkbox } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { commonProps } from './commonprops'

defineOptions({ inheritAttrs: false })

const props = defineProps({
  onToggle: {
    type: Function,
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
  description: {
    type: String,
    required: false,
    default: '',
  },
  checked: {
    type: Boolean,
    default: false,
  },
  static: {
    type: Boolean,
    default: false,
  },
  ...commonProps,
})

const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const modelValue = defineModel<boolean | 'Y' | 'N'>()
if (modelValue.value === 'Y') modelValue.value = true
else if (modelValue.value === 'N') modelValue.value = false
const inputValue = ref(modelValue.value === true)

if (props.static)
  watch(
    () => props.checked,
    () => {
      inputValue.value = props.checked
    },
    { immediate: true }
  )

function setChecked(value: boolean | 'indeterminate') {
  if (props.disabled || typeof value !== 'boolean') return
  inputValue.value = value
  props.onToggle(inputValue.value)
  if (inputValue.value) props.onActive()
  else props.onDeactive()
  modelValue.value = inputValue.value
}

watch(
  () => modelValue.value,
  (value) => (inputValue.value = value === true || value === 'Y')
)
const attrs = useAttrs()

function nativeAttributes() {
  const { class: _class, style: _style, id: _id, 'aria-describedby': _description, 'aria-invalid': _invalid, 'aria-required': _required, ...rest } = attrs
  return rest
}
</script>

<template>
  <BaseInput
    v-bind="props"
    :label="''"
    :class="attrs.class"
    :style="attrs.style"
    :id="attrs.id as string | undefined"
    :ariaDescribedby="attrs['aria-describedby'] as string | undefined"
    :ariaInvalid="attrs['aria-invalid'] as string | boolean | undefined"
    :ariaRequired="attrs['aria-required'] as string | boolean | undefined"
    single-message
    v-slot="{ controlBindings }"
    @validation:touch="emit('validation:touch')"
  >
    <div class="flex w-fit items-center gap-2" @click.stop>
      <M3Checkbox
        v-bind="{ ...nativeAttributes(), ...controlBindings }"
        :model-value="inputValue || checked"
        :label="attrs['aria-labelledby'] ? undefined : label || description"
        :error="Boolean(error)"
        @update:model-value="setChecked"
      />
      <span v-if="attrs['aria-labelledby'] && (label || description)">{{ label || description }}</span>
    </div>
  </BaseInput>
</template>
