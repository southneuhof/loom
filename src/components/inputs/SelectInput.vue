<script setup lang="ts">
import { computed, ref, watch, type PropType } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import type { OptionLoad } from '../../contracts/load'
import type { QueryNamespace } from '../../contracts/query'
import { hasOptionSelection, sameOptionSourceContext, useOptionSelection, useOptionSource } from './useOptionSource'
import { commonProps } from './commonprops'
import type { SelectModelValue } from './selectInput.types'
import BaseInput from './BaseInput.vue'
import { useFieldAttrs } from './useFieldAttrs'
import {
  Button, IconButton,
  Combobox, ComboboxAnchor, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxTrigger,
  Select, SelectContent, SelectItem, SelectTrigger,
} from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import LoadingState from '../base/LoadingState.vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'

defineOptions({ inheritAttrs: false })

const SearchCombobox = Combobox<string, boolean>

type Option = Record<string, unknown>
type SelectionContext = ReturnType<typeof readContext>
type SelectedIdentity = { kind: 'record' | 'value'; value: unknown }
type ModelIdentity =
  | { kind: 'empty' }
  | { kind: 'single'; value: SelectedIdentity }
  | { kind: 'multiple'; values: readonly SelectedIdentity[] }

const props = defineProps({
  placeholder: String,
  data: Array as PropType<readonly Option[]>,
  load: Function as PropType<OptionLoad<Option>>,
  resource: String as PropType<string>,
  namespace: String as PropType<QueryNamespace>,
  searchParameters: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
  defaultToFirst: { type: Boolean, default: false },
  pick: { type: String, default: 'id' },
  view: { type: String, default: 'name' },
  multi: { type: Boolean, default: false },
  searchable: { type: Boolean, default: true },
  asWhole: { type: Boolean, default: false },
  transform: Object as PropType<Record<string, string>>,
  onSelect: { type: Function as PropType<(selection: Option | Option[] | null) => void>, default: () => {} },
  clearable: { type: Boolean, default: true },
  ...commonProps,
})
const modelValue = defineModel<SelectModelValue>()
const emit = defineEmits<{ (event: 'validation:touch'): void }>()
const { fieldProps, nativeAttrs } = useFieldAttrs(props)
const uiDefaults = useFrameworkUiDefaults()
const resolvedPlaceholder = computed(() => props.placeholder ?? uiDefaults.selectPlaceholder)
const source = useOptionSource(props, (options) => transformedOptions(options).map((item) => (
  normalizedIdentity(item[props.pick]) ?? 'null'
)))
const { loading, error: sourceError } = source
const query = ref<string | null>(null)
const comboboxOpen = ref(false)
const selected = ref<Option | Option[] | null>(null)
let suppressDefault = false

function isRecord(value: unknown): value is Option {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function transformedOptions(values: readonly Option[]): Option[] {
  if (!props.transform) return [...values]
  return values.map((value) => {
    const item = { ...value }
    for (const [from, to] of Object.entries(props.transform ?? {})) {
      item[to] = item[from]
      delete item[from]
    }
    return item
  })
}

const data = computed(() => transformedOptions(source.options.value))
const keyedOptions = computed(() => data.value.flatMap((item) => {
  const key = normalizedIdentity(item[props.pick])
  return key === null ? [] : [{ key, item }]
}))
const [DefineOptions, RenderOptions] = createReusableTemplate<{ searchable: boolean }>()
const [DefineClear, RenderClear] = createReusableTemplate<{ overlay?: boolean }>()
const itemLabel = (item: Option) => String(item[props.view] ?? '')
const filteredData = computed(() => {
  const search = query.value?.toLowerCase()
  if (!search) return keyedOptions.value
  return keyedOptions.value.filter(({ item }) => itemLabel(item).toLowerCase().includes(search))
})

function identity(value: unknown, pick = props.pick): unknown {
  return isRecord(value) ? value[pick] : value
}

function normalizedIdentity(value: unknown): string | null {
  return value == null || value === '' ? null : String(value)
}

function modelIdentity(value: SelectModelValue | undefined, context: SelectionContext): ModelIdentity {
  if (value == null || value === '') return { kind: 'empty' }
  if (Array.isArray(value)) {
    return {
      kind: 'multiple',
      values: value.map((item) => ({
        kind: isRecord(item) ? 'record' : 'value',
        value: identity(item, context.pick),
      })),
    }
  }
  if (isRecord(value)) {
    return { kind: 'single', value: { kind: 'record', value: identity(value, context.pick) } }
  }
  return { kind: 'single', value: { kind: 'value', value } }
}

function sameModelIdentity(left: ModelIdentity, right: ModelIdentity): boolean {
  if (left.kind !== right.kind) return false
  if (left.kind === 'empty' || right.kind === 'empty') return true
  if (left.kind === 'single' && right.kind === 'single') {
    return left.value.kind === right.value.kind && Object.is(left.value.value, right.value.value)
  }
  if (left.kind === 'multiple' && right.kind === 'multiple') {
    return left.values.length === right.values.length && left.values.every((value, index) => (
      value.kind === right.values[index]?.kind && value.value === right.values[index]?.value
    ))
  }
  return false
}

function readContext() {
  return {
    source: source.externalContext.value,
    pick: props.pick,
    multi: props.multi,
    asWhole: props.asWhole,
    identityTransform: Object.fromEntries(Object.entries(props.transform ?? {})
      .filter(([from, to]) => from === props.pick || to === props.pick)),
  }
}

function sameContext(left: SelectionContext, right: SelectionContext): boolean {
  return left.pick === right.pick
    && left.multi === right.multi
    && left.asWhole === right.asWhole
    && sameOptionSourceContext(left.source, right.source)
    && (left.source.mode !== 'load' || JSON.stringify(left.identityTransform) === JSON.stringify(right.identityTransform))
}

function modelOption(value: unknown, options = data.value): Option | undefined {
  const valueIdentity = normalizedIdentity(identity(value))
  return options.find((item) => normalizedIdentity(item[props.pick]) === valueIdentity)
}

function pickSelected(): void {
  const value = modelValue.value
  if (props.multi) {
    if (Array.isArray(value) && value.length > 0) {
      selected.value = data.value.filter((item) => value.some((modelItem) => (
        normalizedIdentity(identity(modelItem)) === normalizedIdentity(item[props.pick])
      )))
    } else {
      selected.value = !suppressDefault && props.defaultToFirst && data.value[0] ? [data.value[0]] : []
    }
    return
  }
  if (Array.isArray(value)) {
    selected.value = data.value.filter((item) => value.some((modelItem) => (
      normalizedIdentity(identity(modelItem)) === normalizedIdentity(item[props.pick])
    )))
    return
  }
  if (value == null || value === '') {
    selected.value = !suppressDefault && props.defaultToFirst && data.value[0] ? data.value[0] : null
    return
  }
  selected.value = modelOption(value) ?? null
}

const controlValue = computed(() => {
  const selection = selected.value
  if (props.multi) {
    return Array.isArray(selection)
      ? selection.map((option) => normalizedIdentity(option[props.pick])).filter((key) => key !== null)
      : []
  }
  return selection && !Array.isArray(selection)
    ? normalizedIdentity(selection[props.pick]) ?? undefined
    : undefined
})
const displayValue = computed(() => {
  if (Array.isArray(selected.value)) {
    const labels = selected.value.slice(0, 2).map(itemLabel)
    return labels.join(', ') + (selected.value.length > 2 ? `, +${selected.value.length - 2} more` : '')
  }
  return selected.value ? itemLabel(selected.value) : ''
})

const inputValue = computed(() => query.value ?? (props.multi ? '' : displayValue.value))
const showClear = computed(() => !props.disabled && props.clearable && hasOptionSelection(modelValue.value))

function updateComboboxQuery(value: string): void {
  if (query.value !== null || value !== displayValue.value) query.value = value
}

function updateComboboxOpen(open: boolean | undefined): void {
  comboboxOpen.value = Boolean(open)
  if (!open) query.value = null
}

function preventSearchSubmit(event: KeyboardEvent): void {
  if (comboboxOpen.value) event.preventDefault()
}

const { setModelValue, watchSelection } = useOptionSelection({
  model: modelValue,
  readContext,
  sameContext,
  isStatic: (context) => context.source.mode === 'data',
  identify: modelIdentity,
  sameIdentity: sameModelIdentity,
})

function clearStaleSelection(value: SelectModelValue) {
  suppressDefault = true
  setModelValue(value)
}

function reconcileStaticSelection(value: SelectModelValue | undefined): void {
  if (!hasOptionSelection(value)) return
  const options = transformedOptions(props.data ?? [])
  if (props.multi && Array.isArray(value)) {
    const surviving = value.filter((item) => modelOption(item, options))
    if (surviving.length !== value.length) clearStaleSelection(surviving)
  } else if (props.multi || Array.isArray(value) || !modelOption(value, options)) {
    clearStaleSelection(props.multi ? [] : null)
  }
}

function selectionModelValue(): SelectModelValue {
  if (props.multi) return Array.isArray(selected.value) ? selected.value : []
  if (!selected.value || Array.isArray(selected.value)) return null
  return props.asWhole ? selected.value : selected.value[props.pick] as string | number
}

function updateModelValue(): void {
  setModelValue(selectionModelValue())
}

function commitSelection(selection: Option | Option[] | null): void {
  if (props.disabled) return
  selected.value = selection
  query.value = null
  suppressDefault = !hasOptionSelection(selection)
  updateModelValue()
  props.onSelect(selected.value)
  emit('validation:touch')
}

function handleControlValueChange(value: string | string[] | null | undefined): void {
  if (Array.isArray(value)) {
    const options = new Map(keyedOptions.value.map(({ key, item }) => [key, item]))
    commitSelection(value.map((key) => options.get(key)).filter((item) => item !== undefined))
  } else {
    commitSelection(keyedOptions.value.find(({ key }) => key === value)?.item ?? null)
  }
}

function handleItemSelect(key: string, item: Option): void {
  if (controlValue.value === key) commitSelection(item)
}

watchSelection(({ change, model }) => {
  if (change === 'static') reconcileStaticSelection(model)
  else if (change === 'stale') clearStaleSelection(props.multi ? [] : null)
  else if (change === 'model') suppressDefault = false
  pickSelected()
})

watch([data, loading], () => {
  pickSelected()
  if (suppressDefault || hasOptionSelection(modelValue.value)) return
  if (props.multi) {
    if (!Array.isArray(modelValue.value)) setModelValue([])
  } else if (!loading.value && props.defaultToFirst && data.value[0]) {
    selected.value = data.value[0]
    updateModelValue()
  }
}, { immediate: true })
</script>

<template>
  <DefineOptions v-slot="{ searchable }">
    <LoadingState v-if="loading" size="sm" />
    <div v-else-if="sourceError" role="alert" class="flex items-center justify-between gap-2 px-4 py-3 text-xs text-error">
      <span>{{ sourceError.message }}</span>
      <Button type="button" variant="text" @click="source.refresh">{{ uiDefaults.retryLabel }}</Button>
    </div>
    <template v-else-if="(searchable ? filteredData : keyedOptions).length">
      <component
        :is="searchable ? ComboboxItem : SelectItem"
        v-for="{ key, item } in searchable ? filteredData : keyedOptions"
        :key="key"
        :value="key"
        @select="handleItemSelect(key, item)"
      >{{ itemLabel(item) }}</component>
    </template>
    <component :is="searchable ? ComboboxEmpty : 'p'" v-else class="px-4 py-3 text-xs text-muted">
      {{ uiDefaults.emptyOptionsLabel }}
    </component>
  </DefineOptions>

  <DefineClear v-slot="{ overlay }">
    <IconButton
      v-if="showClear"
      variant="standard"
      type="button"
      :ariaLabel="uiDefaults.clearSelectionLabel"
      :class="overlay ? 'absolute end-1 top-1/2 -translate-y-1/2' : undefined"
      @click="commitSelection(props.multi ? [] : null)"
    >
      <Icon name="close" />
    </IconButton>
  </DefineClear>

  <BaseInput
    v-bind="fieldProps()"
    class="w-full min-w-0 max-w-full"
    v-slot="{ controlBindings }"
  >
    <div v-if="!props.searchable" class="relative min-w-0">
      <Select :model-value="controlValue ?? ''" :multiple="props.multi" :disabled="props.disabled" @update:model-value="handleControlValueChange">
        <SelectTrigger
          v-bind="{ ...nativeAttrs(), ...controlBindings }"
          :error="Boolean(error)"
          :disabled="props.disabled"
          :placeholder="resolvedPlaceholder"
          :class="showClear ? 'pe-12' : undefined"
        >
          <span class="min-w-0 truncate" :class="{ 'text-muted': !displayValue }">{{ displayValue || resolvedPlaceholder }}</span>
          <template v-if="showClear" #trailing-icon><span /></template>
        </SelectTrigger>
        <SelectContent align="start" :side-offset="4" class="max-h-80 min-w-[var(--m3-trigger-width)]">
          <RenderOptions :searchable="false" />
        </SelectContent>
      </Select>
      <RenderClear :overlay="true" />
    </div>
    <SearchCombobox
      v-else
      :model-value="controlValue ?? null"
      :open="comboboxOpen"
      :multiple="props.multi"
      :disabled="props.disabled"
      :ignore-filter="true"
      :open-on-click="true"
      :reset-search-term-on-blur="false"
      :reset-search-term-on-select="false"
      @update:model-value="handleControlValueChange"
      @update:open="updateComboboxOpen"
    >
      <ComboboxAnchor :error="Boolean(error)" :disabled="props.disabled" class="pe-2">
        <ComboboxInput
          v-bind="{
            ...nativeAttrs(),
            ...controlBindings,
            required: undefined,
            placeholder: (props.multi && displayValue) || resolvedPlaceholder,
          }"
          :model-value="inputValue"
          :display-value="() => displayValue"
          :class="['truncate', props.multi && displayValue && 'placeholder:text-on-surface']"
          @update:model-value="updateComboboxQuery"
          @keydown.enter="preventSearchSubmit"
        />
        <RenderClear />
        <ComboboxTrigger v-bind="{ type: 'button' }" />
      </ComboboxAnchor>
      <ComboboxContent align="start" :side-offset="4" class="max-h-80">
        <RenderOptions :searchable="true" />
      </ComboboxContent>
    </SearchCombobox>
  </BaseInput>
</template>
