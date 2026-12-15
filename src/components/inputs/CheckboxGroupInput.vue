<script setup lang="ts">
import { computed } from 'vue'
import LoadingState from '../base/LoadingState.vue'
import { commonProps } from './commonprops'
import BaseInput from './BaseInput.vue'
import Checkbox from './CheckboxInput.vue'
import { optionProps, useOptionSelection, useOptionSource } from './useOptionSource'

type Option = Record<string, unknown>
type ModelValue = Array<string | number | Record<string, unknown>>

const props = defineProps({
  uniqueIDAs: String,
  ...optionProps,
  ...commonProps,
})
const modelValue = defineModel<ModelValue>({ default: () => [] })
const source = useOptionSource(props)
const { options: data, staticKeys, loading, error, refresh } = source

function identity(value: unknown, pick = props.pick, uniqueIDAs = props.uniqueIDAs): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  const item = value as Record<string, unknown>
  return uniqueIDAs && item[pick] === undefined ? item[uniqueIDAs] : item[pick]
}

const { setModelValue, watchSelection } = useOptionSelection(
  modelValue,
  () => ({ ...source.context(props.uniqueIDAs), uniqueIDAs: props.uniqueIDAs }),
  (value, { pick, uniqueIDAs }) => (value ?? []).flatMap((item) => [typeof item, identity(item, pick, uniqueIDAs)]),
)
const selectedIds = computed(() => modelValue.value.map((value) => identity(value)))

watchSelection(({ change, model }) => {
  if (change === 'static') setModelValue((model ?? []).filter((value) => staticKeys.value?.some((key) => Object.is(key, identity(value)))))
  else if (change === 'stale') setModelValue([])
})

function handleItemClick(item: Option): void {
  if (props.disabled) return
  const current = modelValue.value ?? []
  const itemIdentity = item[props.pick]
  const remaining = current.filter((value) => !Object.is(identity(value), itemIdentity))
  if (remaining.length !== current.length) return setModelValue(remaining)
  const value = props.uniqueIDAs
    ? Object.fromEntries(Object.entries(item).filter(([key]) => key !== props.pick).concat([[props.uniqueIDAs, itemIdentity]]))
    : item
  setModelValue([...current, value])
}
</script>

<template>
  <BaseInput v-bind="props" group-label v-slot="{ controlBindings }">
    <LoadingState v-if="loading" size="sm" label="Loading options…" />
    <p v-else-if="error" class="text-error">{{ error.message }} <button type="button" @click="refresh">Try again</button></p>
    <div v-else role="group" :aria-labelledby="typeof $attrs['aria-labelledby'] === 'string' ? $attrs['aria-labelledby'] : label ? `${controlBindings.id}-label` : undefined" :aria-describedby="controlBindings['aria-describedby']" class="grid gap-4 grid-dynamic-[250px]" :aria-required="controlBindings['aria-required']" :aria-invalid="controlBindings['aria-invalid']">
      <template v-for="(item, index) in data">
        <Checkbox
          v-bind="{ ...controlBindings, id: index === 0 ? controlBindings.id : undefined, required: false }"
          :description="String(item[view] ?? '')"
          :onToggle="() => handleItemClick(item)"
          :model-value="selectedIds.some((id) => Object.is(id, item[pick]))"
        />
      </template>
    </div>
  </BaseInput>
</template>
