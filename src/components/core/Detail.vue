<script setup lang="ts" generic="TRecord extends object = Record<string, unknown>, TContext extends object = Readonly<Record<string, unknown>>">
import { getCurrentInstance, onBeforeUpdate, useSlots } from 'vue'
import type { DetailProps } from '../../contracts'
import DetailFields from './DetailFields.vue'
import LoadingState from '../base/LoadingState.vue'
import { useRecord } from './useRecord'
import { assertSingleDataSource } from './useCoreData'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'

const props = withDefaults(defineProps<DetailProps<TRecord, TContext>>(), {
  searchParameters: () => ({}),
})

const instance = getCurrentInstance()
assertSingleDataSource('Detail', props.data, props.load, 'record', instance?.vnode.props ?? {})
onBeforeUpdate(() => assertSingleDataSource('Detail', props.data, props.load, 'record', instance?.vnode.props ?? {}))

const uiDefaults = useFrameworkUiDefaults()
const slots = useSlots()
const valueSlotNames = () => Object.keys(slots).filter((name) => name.startsWith('value:'))
const recordReader = useRecord(() => props)
const record = recordReader.record

defineExpose({ refresh: recordReader.refresh })
</script>

<template>
  <div class="is-detail">
    <slot v-if="recordReader.loading.value && !record" name="loading">
      <LoadingState />
    </slot>

    <slot v-else-if="recordReader.error.value && !record" name="error" :error="recordReader.error.value">
      <p role="alert">{{ recordReader.error.value?.message }}</p>
    </slot>

    <slot v-else-if="!record" name="empty">
      <p>{{ uiDefaults.notFoundLabel }}</p>
    </slot>

    <div v-else class="overflow-x-auto">
      <slot v-if="recordReader.error.value" name="read-error" :error="recordReader.error.value" :refresh="recordReader.refresh">
        <p role="alert">{{ recordReader.error.value.message }}</p>
      </slot>
      <DetailFields :record="record" :schema="props.schema" :fields="props.fields" :labels="props.labels" :sections="props.sections" :context="props.context">
        <template v-for="name in valueSlotNames()" :key="name" #[name]="scope">
          <slot :name="name" v-bind="scope ?? {}" />
        </template>
      </DetailFields>
    </div>
  </div>
</template>
