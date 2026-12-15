<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import BaseInput from './BaseInput.vue'
import DatepickerControlInput from './DatepickerControlInput.vue'
import { periodProps } from './datepickerPopup'

const props = defineProps(periodProps)
const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const modelValue = defineModel<Date | number>()
if (!modelValue.value && props.defaultToCurrent) {
  modelValue.value = new Date().getFullYear()
}

const datepickerRef = ref<HTMLElement | null>(null)

async function scrollToCurrentYear() {
  await nextTick()
  requestAnimationFrame(() => {
    const cells = datepickerRef.value?.querySelectorAll('.dp__overlay_cell') ?? []
    const year = String(new Date().getFullYear())
    Array.from(cells).find((cell) => cell.textContent?.trim() === year)?.scrollIntoView({ block: 'center' })
  })
}
onMounted(() => { if (props.inline) void scrollToCurrentYear() })
</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <div ref="datepickerRef">
      <DatepickerControlInput v-model="modelValue" period="year" :bindings="controlBindings"
        :inline="inline" :locale="locale" :placeholder="placeholder" :teleport="teleport"
        @open="scrollToCurrentYear" @validation:touch="emit('validation:touch')" />
    </div>
  </BaseInput>
</template>
