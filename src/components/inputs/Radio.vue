<script setup lang="ts">
import { useAttrs, type PropType } from 'vue'
import { RadioGroup, RadioGroupItem } from '@southneuhof/loom-m3-vue'

defineOptions({ inheritAttrs: false })

defineProps({
  checked: { type: Boolean, default: false },
  description: String,
  direction: {
    type: String as PropType<'column' | 'row'>,
    default: 'row',
  },
})

const attrs = useAttrs()
const emit = defineEmits<{ 'update:checked': [value: boolean] }>()
const controlKeys = ['id', 'name', 'disabled', 'required', 'tabindex']

function radioAttrs(control: boolean): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(attrs).filter(([key]) => (controlKeys.includes(key) || key.startsWith('aria-')) === control),
  )
}
</script>

<template>
  <RadioGroup
    v-bind="radioAttrs(false)"
    :model-value="checked ? 'option' : ''"
    :class="direction === 'row' ? 'flex-row' : 'flex-col [&_[data-slot=radio-group-field]]:flex-col'"
  >
    <RadioGroupItem
      v-bind="radioAttrs(true)"
      value="option"
      :label="description"
      @click="emit('update:checked', !checked)"
    >
      <template v-if="$slots.label" #default><slot name="label" /></template>
    </RadioGroupItem>
  </RadioGroup>
</template>
