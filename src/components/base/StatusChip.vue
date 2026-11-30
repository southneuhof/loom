<script setup lang="ts">
import { Chip } from '@southneuhof/loom-m3-vue'
import { computed } from 'vue'

type StatusChipColor = 'primary' | 'secondary' | 'tertiary' | 'warning' | 'error' | 'info' | 'success' | 'neutral'

const props = withDefaults(defineProps<{
  color?: StatusChipColor | null
  variant?: 'fill' | 'tonal' | 'outline'
  interactive?: boolean
}>(), {
  color: 'primary',
  variant: 'fill',
  interactive: false,
})

const colorMap = {
  primary: {
    fill: 'bg-primary text-on-primary',
    tonal: 'bg-primary-container text-on-primary-container',
    outline: 'bg-transparent outline outline-1 -outline-offset-1 outline-primary/[24%]',
  },
  secondary: {
    fill: 'bg-secondary text-on-secondary',
    tonal: 'bg-secondary-container text-on-secondary-container',
    outline: 'bg-transparent outline outline-1 -outline-offset-1 outline-secondary/[24%]',
  },
  tertiary: {
    fill: 'bg-tertiary text-on-tertiary',
    tonal: 'bg-tertiary-container text-on-tertiary-container',
    outline: 'bg-transparent outline outline-1 -outline-offset-1 outline-tertiary/[24%]',
  },
  success: {
    fill: 'bg-success text-on-success',
    tonal: 'bg-success-container text-on-success-container',
    outline: 'bg-transparent outline outline-1 -outline-offset-1 outline-success/[24%]',
  },
  error: {
    fill: 'bg-error text-on-error',
    tonal: 'bg-error-container text-on-error-container',
    outline: 'bg-transparent outline outline-1 -outline-offset-1 outline-error/[24%]',
  },
  warning: {
    fill: 'bg-warning text-on-warning',
    tonal: 'bg-warning-container text-on-warning-container',
    outline: 'bg-transparent outline outline-1 -outline-offset-1 outline-warning/[24%]',
  },
  info: {
    fill: 'bg-info text-on-info',
    tonal: 'bg-info-container text-on-info-container',
    outline: 'bg-transparent outline outline-1 -outline-offset-1 outline-info/[24%]',
  },
  neutral: {
    fill: 'bg-surface-variant text-on-surface-variant',
    tonal: 'bg-surface-container-high text-on-surface',
    outline: 'bg-transparent outline outline-1 -outline-offset-1 outline-outline/[24%]',
  },
}

const tone = computed(() => props.color === null
  ? 'bg-surface-container-highest text-on-surface'
  : colorMap[props.color][props.variant])
</script>

<template>
  <Chip v-if="interactive" variant="assist" :class="['w-fit border-0', tone]">
    <slot />
  </Chip>
  <span v-else :class="['inline-flex w-fit items-center rounded-m3-sm px-2 py-1 m3-label-large', tone]">
    <slot />
  </span>
</template>
