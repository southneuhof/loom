<script setup lang="ts">
import { computed } from 'vue'
import { isRecord } from '../../contracts'
import LoadingState from '../base/LoadingState.vue'
import { commonProps } from './commonprops'
import BaseInput from './BaseInput.vue'
import Checkbox from './CheckboxInput.vue'
import { optionProps, useOptionSelection, useOptionSource } from './useOptionSource'

const props = defineProps({ ...optionProps, ...commonProps })
const modelValue = defineModel<Array<string | number | Record<string, unknown>>>({ default: () => [] })
const source = useOptionSource(props)
const { options: data, staticKeys, loading, error, refresh } = source
const identity = (value: unknown, pick = props.pick) => isRecord(value) ? value[pick] : value
const { setModelValue, watchSelection } = useOptionSelection(modelValue, () => source.context(), (value, { pick }) => (value ?? []).flatMap((item) => [typeof item, identity(item, pick)]))
const selectedIds = computed(() => modelValue.value.map((value) => identity(value)))

watchSelection(({ change, model }) => {
  if (change === 'static') setModelValue((model ?? []).filter((value) => staticKeys.value?.some((key) => Object.is(key, identity(value)))))
  else if (change === 'stale') setModelValue([])
})

function toggle(item: Record<string, unknown>) {
  if (props.disabled) return
  const current = modelValue.value ?? []
  const remaining = current.filter((value) => !Object.is(identity(value), item[props.pick]))
  setModelValue(remaining.length !== current.length ? remaining : [...current, item])
}
</script>

<template>
  <BaseInput v-bind="props" group-label v-slot="{ controlBindings }">
    <LoadingState v-if="loading" size="sm" label="Loading options…" />
    <p v-else-if="error" class="text-error">{{ error.message }} <button type="button" @click="refresh">Try again</button></p>
    <div v-else role="group" :aria-labelledby="typeof $attrs['aria-labelledby'] === 'string' ? $attrs['aria-labelledby'] : label ? `${controlBindings.id}-label` : undefined"
      :aria-describedby="controlBindings['aria-describedby']" :aria-required="controlBindings['aria-required']" :aria-invalid="controlBindings['aria-invalid']"
      class="grid gap-4 grid-dynamic-[250px]">
      <Checkbox v-for="(item, index) in data" :key="index" v-bind="{ ...controlBindings, id: index === 0 ? controlBindings.id : undefined, required: false }"
        :description="String(item[view] ?? '')" :on-toggle="() => toggle(item)" :model-value="selectedIds.some((id) => Object.is(id, item[pick]))" />
    </div>
  </BaseInput>
</template>
