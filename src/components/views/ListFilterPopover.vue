<script setup lang="ts" generic="TInput extends object, TKeys extends string">
import { Button, IconButton, Popover, PopoverContent, PopoverTrigger } from '@southneuhof/loom-m3-vue'
import { computed, ref } from 'vue'
import { getOutsideInteractionSelectors } from '../../utilities/outside-interaction'
import Icon from '../base/Icon.vue'
import StatusChip from '../base/StatusChip.vue'
import FormRendering from '../core/FormRendering.vue'

type FormProps = Parameters<typeof FormRendering<TInput, TKeys>>[0]

const props = withDefaults(defineProps<{
  session?: FormProps['session']
  sections?: FormProps['sections']
  context?: FormProps['context']
  activeFilterKeys: readonly string[]
  resetLabel?: string
  apply: () => Promise<boolean>
}>(), {
  resetLabel: 'Reset filter',
})

const emit = defineEmits<{ reset: [] }>()
const open = ref(false)
const activeFilters = computed(() => props.activeFilterKeys.map((key) => ({
  key,
  label: props.session?.visibleFields.value.find((field) => field.key === key)?.label ?? key,
})))

async function applyFilters() {
  if (await props.apply()) open.value = false
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <IconButton variant="standard" ariaLabel="Filter">
        <Icon name="filter" />
      </IconButton>
    </PopoverTrigger>
    <PopoverContent align="start" :side-offset="4" :preserve-outside-interaction="getOutsideInteractionSelectors()">
      <div v-if="activeFilters.length" class="flex flex-wrap gap-2" role="group" aria-label="Active filters">
        <StatusChip v-for="filter in activeFilters" :key="filter.key" color="secondary" variant="tonal">
          {{ filter.label }}
        </StatusChip>
      </div>
      <div v-if="session" class="flex flex-col gap-5">
        <FormRendering :session="session" :sections="sections" :context="context" />
      </div>
      <div class="flex justify-end gap-2">
        <Button type="button" variant="text" @click="emit('reset')">{{ resetLabel }}</Button>
        <Button type="button" @click="applyFilters">Apply filters</Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
