<script setup lang="ts">
import { computed, onMounted, ref, useAttrs, watch, type PropType } from 'vue'
import type { OptionLoad } from '../../contracts/load'
import type { QueryNamespace } from '../../contracts/query'
import { sameOptionSourceContext, useOptionSource } from './useOptionSource'
import { commonProps } from './commonprops'
import type { SelectModelValue } from './selectInput.types'
import BaseInput from './BaseInput.vue'
import {
  Button, IconButton,
  Combobox, ComboboxAnchor, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxTrigger,
  Select, SelectContent, SelectItem, SelectTrigger,
} from '@southneuhof/loom-m3-vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import LoadingState from '../base/LoadingState.vue'
import { useFrameworkUiDefaults } from '../views/uiDefaults'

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
const attrs = useAttrs()
const uiDefaults = useFrameworkUiDefaults()
const resolvedPlaceholder = computed(() => props.placeholder ?? uiDefaults.selectPlaceholder)
const source = useOptionSource(props, (options) => transformedOptions(options).map((item) => (
  normalizedIdentity(item[props.pick]) ?? 'null'
)))
const loading = source.loading
const sourceError = source.error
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
const filteredData = computed(() => {
  const search = query.value?.toLowerCase()
  if (!search) return keyedOptions.value
  return keyedOptions.value.filter(({ item }) => String(item[props.view] ?? '').toLowerCase().includes(search))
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
    const labels = selected.value.slice(0, 2).map((item) => String(item[props.view] ?? ''))
    return labels.join(', ') + (selected.value.length > 2 ? `, +${selected.value.length - 2} more` : '')
  }
  return selected.value ? String(selected.value[props.view] ?? '') : ''
})

const inputValue = computed(() => query.value ?? (props.multi ? '' : displayValue.value))
const showClear = computed(() => !props.disabled && props.clearable && hasSelection(modelValue.value))

function wrapperAttributes() {
  return Object.fromEntries(Object.entries(attrs).filter(([key]) => (
    key !== 'class' && key !== 'aria-label' && key !== 'aria-labelledby'
  )))
}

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

function readModelIdentity(context = readContext()): ModelIdentity {
  return modelIdentity(modelValue.value, context)
}

let previousContext = readContext()
let previousModelIdentity = readModelIdentity(previousContext)
let initialState = true

function setModelValue(value: SelectModelValue): void {
  const context = readContext()
  const nextIdentity = modelIdentity(value, context)
  if (sameModelIdentity(readModelIdentity(context), nextIdentity)) return
  modelValue.value = value
  previousModelIdentity = nextIdentity
}

function reconcileStaticSelection(value: SelectModelValue | undefined): void {
  const staticOptions = transformedOptions(props.data ?? [])
  if (props.multi) {
    if (!Array.isArray(value)) {
      if (value != null && value !== '') {
        suppressDefault = true
        setModelValue([])
      }
      selected.value = []
      return
    }
    const surviving = value.filter((item) => staticOptions.some((option) => (
      normalizedIdentity(option[props.pick]) === normalizedIdentity(identity(item))
    )))
    selected.value = staticOptions.filter((option) => surviving.some((item) => (
      normalizedIdentity(option[props.pick]) === normalizedIdentity(identity(item))
    )))
    if (surviving.length !== value.length) {
      suppressDefault = true
      setModelValue(surviving)
    }
    return
  }
  if (Array.isArray(value)) {
    if (value.length > 0) {
      suppressDefault = true
      setModelValue(null)
    }
    selected.value = null
    return
  }
  if (value == null || value === '') return
  if (!staticOptions.some((option) => normalizedIdentity(option[props.pick]) === normalizedIdentity(identity(value)))) {
    suppressDefault = true
    selected.value = null
    setModelValue(null)
  }
}

function hasSelection(value: SelectModelValue | undefined): boolean {
  return Array.isArray(value) ? value.length > 0 : value != null && value !== ''
}

function handleContextChange(nextContext: SelectionContext, modelChanged: boolean): void {
  if (nextContext.source.mode === 'data') {
    reconcileStaticSelection(modelValue.value)
    return
  }
  if (modelChanged || !hasSelection(modelValue.value)) return
  suppressDefault = true
  selected.value = props.multi ? [] : null
  setModelValue(props.multi ? [] : null)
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
  suppressDefault = !hasSelection(selection)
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

watch(() => ({ context: readContext(), model: modelValue.value }), ({ context, model }) => {
  const modelChanged = !sameModelIdentity(previousModelIdentity, modelIdentity(model, previousContext))
  const contextChanged = !sameContext(previousContext, context)
  const isInitialState = initialState
  initialState = false
  previousContext = context
  previousModelIdentity = modelIdentity(model, context)
  if (isInitialState && context.source.mode === 'data') reconcileStaticSelection(model)
  else if (contextChanged) handleContextChange(context, modelChanged)
  else if (modelChanged) suppressDefault = false
  pickSelected()
}, { immediate: true, deep: true, flush: 'pre' })

watch([data, loading], () => {
  pickSelected()
  if (loading.value || suppressDefault || hasSelection(modelValue.value)) return
  if (props.multi) {
    if (!Array.isArray(modelValue.value)) setModelValue([])
  } else if (props.defaultToFirst && data.value[0]) {
    selected.value = data.value[0]
    updateModelValue()
  }
}, { immediate: true })

onMounted(() => {
  if (props.multi && modelValue.value == null) {
    selected.value = []
    setModelValue([])
  }
})
</script>

<template>
  <BaseInput
    v-bind="{ ...props, ...wrapperAttributes() }"
    :class="['w-full min-w-0 max-w-full', $attrs.class]"
    single-message
    v-slot="{ controlBindings }"
  >
    <div v-if="!props.searchable" class="relative min-w-0">
      <Select :model-value="controlValue ?? ''" :multiple="props.multi" :disabled="props.disabled" @update:model-value="handleControlValueChange">
        <SelectTrigger
          v-bind="{ ...controlBindings, 'aria-label': $attrs['aria-label'], 'aria-labelledby': $attrs['aria-labelledby'] }"
          :error="Boolean(error)"
          :disabled="props.disabled"
          :placeholder="resolvedPlaceholder"
          :class="showClear ? 'pe-12' : undefined"
        >
          <span class="min-w-0 truncate" :class="{ 'text-muted': !displayValue }">{{ displayValue || resolvedPlaceholder }}</span>
          <template v-if="showClear" #trailing-icon><span /></template>
        </SelectTrigger>
        <SelectContent align="start" :side-offset="4" class="max-h-80 min-w-[var(--m3-trigger-width)]">
          <LoadingState v-if="loading" size="sm" />
          <div v-else-if="sourceError" role="alert" class="flex items-center justify-between gap-2 px-4 py-3 text-xs text-error">
            <span>{{ sourceError.message }}</span>
            <Button type="button" variant="text" @click="source.refresh">{{ uiDefaults.retryLabel }}</Button>
          </div>
          <template v-else-if="keyedOptions.length">
            <SelectItem v-for="{ key, item } in keyedOptions" :key="key" :value="key" @select="handleItemSelect(key, item)">
              {{ item[view] }}
            </SelectItem>
          </template>
          <p v-else class="px-4 py-3 text-xs text-muted">{{ uiDefaults.emptyOptionsLabel }}</p>
        </SelectContent>
      </Select>
      <IconButton
        v-if="showClear"
        variant="standard"
        type="button"
        :ariaLabel="uiDefaults.clearSelectionLabel"
        class="absolute end-1 top-1/2 -translate-y-1/2"
        @click="commitSelection(props.multi ? [] : null)"
      >
        <Icon name="close" />
      </IconButton>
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
            ...controlBindings,
            required: undefined,
            'aria-labelledby': $attrs['aria-labelledby'],
            placeholder: (props.multi && displayValue) || resolvedPlaceholder,
          }"
          :ariaLabel="typeof $attrs['aria-label'] === 'string' ? $attrs['aria-label'] : undefined"
          :model-value="inputValue"
          :display-value="() => displayValue"
          :class="['truncate', props.multi && displayValue && 'placeholder:text-on-surface']"
          @update:model-value="updateComboboxQuery"
          @keydown.enter="preventSearchSubmit"
        />
        <IconButton
          v-if="showClear"
          variant="standard"
          type="button"
          :ariaLabel="uiDefaults.clearSelectionLabel"
          @click="commitSelection(props.multi ? [] : null)"
        >
          <Icon name="close" />
        </IconButton>
        <ComboboxTrigger v-bind="{ type: 'button' }" />
      </ComboboxAnchor>
      <ComboboxContent align="start" :side-offset="4" class="max-h-80">
        <LoadingState v-if="loading" size="sm" />
        <div v-else-if="sourceError" role="alert" class="flex items-center justify-between gap-2 px-4 py-3 text-xs text-error">
          <span>{{ sourceError.message }}</span>
          <Button type="button" variant="text" @click="source.refresh">{{ uiDefaults.retryLabel }}</Button>
        </div>
        <template v-else-if="filteredData.length">
          <ComboboxItem v-for="{ key, item } in filteredData" :key="key" :value="key" @select="handleItemSelect(key, item)">
            {{ item[view] }}
          </ComboboxItem>
        </template>
        <ComboboxEmpty v-else class="text-xs text-muted">{{ uiDefaults.emptyOptionsLabel }}</ComboboxEmpty>
      </ComboboxContent>
    </SearchCombobox>
  </BaseInput>
</template>
