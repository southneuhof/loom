<script setup lang="ts">
import type { PropType } from 'vue'
import { Textarea } from '@southneuhof/loom-m3-vue'
import BaseInput from './BaseInput.vue'
import { useConstrainedInput } from './numericInput'
import { fieldAttrs, nativeAttrs } from './fieldAttrs'
import { commonProps, type ValidationEvents } from './commonprops'
import type { TextareaInputConstraint, TextareaInputModelValue } from './textInput.types'

const props = defineProps({
  constraint: { type: Array as PropType<readonly TextareaInputConstraint[]>, default: ['text', 'number'] },
  placeholder: { type: String, default: '' },
  rows: { type: Number, default: 3 },
  ...commonProps,
})

defineOptions({ inheritAttrs: false })

const modelValue = defineModel<TextareaInputModelValue<readonly TextareaInputConstraint[]>>()
const emit = defineEmits<ValidationEvents>()
const { text: inputValue, updateText, guard } = useConstrainedInput(
  modelValue,
  () => props.constraint.length === 1 ? (props.constraint[0] === 'number' ? 'integer' : 'text') : undefined,
  (message) => emit('validation:error', message),
)
</script>

<template>
  <BaseInput
    v-bind="fieldAttrs(props, $attrs)"
    v-slot="{ controlBindings }"
    @validation:touch="emit('validation:touch')"
  >
    <Textarea
      v-bind="nativeAttrs($attrs, controlBindings)"
      :model-value="inputValue"
      :rows="rows"
      :placeholder="placeholder"
      :error="Boolean(error)"
      @update:model-value="updateText"
      @beforeinput="guard"
    >
      <template v-if="$slots.action" #trailing>
        <slot name="action" />
      </template>
    </Textarea>
  </BaseInput>
</template>
