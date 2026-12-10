<script setup lang="ts" generic="TSchema extends RawSchema<object, object>, TContext extends object = Readonly<Record<string, unknown>>">
import { computed, useSlots } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import type { DetailViewControls, DetailViewProps, DetailViewReadyProps } from './contracts'
import type { RawSchema, RawSchemaOutput } from '../../schemas/contracts'
import { useRecord } from '../core/useRecord'
import DetailFields from '../core/DetailFields.vue'
import { Button, Card, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, IconButton } from '@southneuhof/loom-m3-vue'
import Icon from '../base/Icon.vue'
import LoadingState from '../base/LoadingState.vue'
import ExportPreview from '../../exports/ExportPreview.vue'
import { useExport } from '../../exports/useExport'
import { createExportSnapshot, mergeReportConfiguration } from '../../exports/document'
import { resolveDisplayFields } from '../../display/resolveDisplay'
import { composeSourceGuards } from '../../resources/sourceGuard'
import { WriteRefreshError } from '../../contracts/results'
import { stableValue } from '../../query/keys'
import PageHeader from './PageHeader.vue'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { withCurrentQuery } from './routeQuery'
import { useDeleteAction } from './useDeleteAction'

type TRecord = RawSchemaOutput<TSchema>

const props = withDefaults(defineProps<DetailViewProps<TRecord, TContext> & { detail: { schema: TSchema } }>(),
  { backTo: undefined, afterDeleteTo: undefined, updateRoute: undefined })
const router = useRouter()
const uiDefaults = useFrameworkUiDefaults()
const { record, error, loading, refresh } = useRecord<TRecord, TContext>(() => props.detail)
const backTo = computed(() => props.backTo === false ? undefined : props.backTo)

const deleteIdentity = computed(() => {
  const identify = props.recordIdentity ?? props.detail.recordIdentity
  return JSON.stringify(stableValue(props.detail.id ?? (record.value && identify?.(record.value))))
})
const deleteAction = useDeleteAction<TRecord>({
  view: 'detail',
  scope: [
    () => props.detail.resource,
    () => deleteIdentity.value,
    () => deleteIdentity.value === 'null' ? props.detail.data ?? props.detail.load : undefined,
  ],
  key: () => deleteIdentity.value,
  action: () => props.deleteRecord,
})

const updateTarget = computed(() => {
  if (!record.value || !props.updateRoute || props.can?.('update', record.value) === false) return
  const target = props.updateRoute(record.value)
  return target === undefined ? undefined : withCurrentQuery(target, router)
})
const canDelete = computed(() => Boolean(record.value && props.deleteRecord && props.can?.('delete', record.value) !== false))
const deleteState = computed(() => deleteAction.state(deleteIdentity.value))

async function removeRecord() {
  const revision = deleteAction.revision.value
  if (!await deleteAction.confirm(record.value!, deleteIdentity.value) || revision !== deleteAction.revision.value) return
  const destination = props.afterDeleteTo === false ? undefined : (props.afterDeleteTo ?? backTo.value)
  try {
    if (destination === 'history') router.back()
    else if (destination) await router.replace(withCurrentQuery(destination, router))
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error))
  }
}

const exportConfiguration = computed(() => {
  const configuration = typeof props.export === 'object' ? props.export : {}
  return { ...configuration, orientation: configuration.orientation ?? 'portrait' as const, formats: configuration.formats ?? ['pdf'] as const }
})
const exportState = useExport({
  available: () => Boolean(props.export) && Boolean(record.value) && (props.exportAccess?.(record.value) ?? true) && !loading.value && !error.value,
  source: () => [props.detail, props.export, record.value],
  configuration: exportConfiguration,
  async prepare(signal) {
    signal.throwIfAborted()
    let current = record.value
    if (!current) throw new Error('[loom] Export record is not ready.')
    const source = props.detail
    const { detail: override, title = props.title } = exportConfiguration.value
    const configuration = mergeReportConfiguration(source, override)
    const sourceGuard = source.sourceGuard
    const overrideGuard = override?.sourceGuard
    const guard = sourceGuard && overrideGuard ? composeSourceGuards(sourceGuard, overrideGuard) : sourceGuard ?? overrideGuard
    const loadContext = { id: source.id, searchParameters: { ...override?.searchParameters, ...source.searchParameters }, signal }
    const alternateLoad = override?.load
    guard?.beforeLoad(loadContext)
    if (alternateLoad && alternateLoad !== source.load) {
      if (!sourceGuard) throw new Error('[loom] An alternate export loader requires the effective sourceGuard.')
      current = await alternateLoad(loadContext)
      if (!current) throw new Error('[loom] Export record was not found.')
    }
    const alternateData = override?.data
    if (alternateData !== undefined && alternateData !== record.value) {
      if (!sourceGuard) throw new Error('[loom] Alternate export data requires the effective sourceGuard.')
      current = alternateData
    }
    guard?.record(current)
    if (source.recordIdentity && source.id !== undefined && JSON.stringify(stableValue(source.recordIdentity(current))) !== JSON.stringify(stableValue(source.id))) throw new Error('[loom] Export loader returned a different record identity.')
    if (!(props.exportAccess?.(current) ?? true)) throw new Error('[loom] Export record access is not allowed.')
    signal.throwIfAborted()
    const context = configuration.context ?? ({} as TContext)
    return createExportSnapshot({ kind: 'fields', title, rows: [current], context, config: configuration, fields: resolveDisplayFields({ entries: configuration.fields, labels: configuration.labels, context, record: current, surface: 'detail' }) })
  },
})
const exportControls = exportState.controls
const controls = computed<DetailViewControls<TRecord>>(() => ({
  record: record.value,
  loading: loading.value,
  error: error.value,
  refresh,
  exportControls: exportControls.value,
  updateTarget: updateTarget.value,
  can: props.can,
  deleteRecord: props.deleteRecord ? deleteAction.run : undefined,
  deleteState: deleteState.value,
}))
const readyProps = computed<DetailViewReadyProps<TRecord, TContext> | undefined>(() => {
  const current = record.value
  if (!current) return undefined
  const { load, ...configuration } = props.detail
  return { record: current, exportControls: exportControls.value, detail: { ...configuration, data: current } }
})
const slots = useSlots()
const detailSlotNames = () => Object.keys(slots).filter(name => name.startsWith('value:'))
const hasHeaderControls = () => slots.controls || updateTarget.value || canDelete.value || exportControls.value.available
</script>

<template>
  <section class="is-detail-view flex flex-col gap-2">
    <slot name="header" v-bind="controls" :export-controls="exportControls">
      <PageHeader :title="title ?? ''" :description="description" :back-to="backTo">
        <template v-if="$slots.title" #title><slot name="title" v-bind="controls" /></template>
        <template v-if="$slots.description" #description><slot name="description" v-bind="controls" /></template>
        <template v-if="hasHeaderControls()" #controls>
          <slot v-if="exportControls.available" name="export-action" :export-controls="exportControls">
            <IconButton type="button" variant="standard" :ariaLabel="uiDefaults.exportLabel" :disabled="exportControls.disabled" @click="exportControls.printPdf">
              <Icon name="download" size="base" />
            </IconButton>
          </slot>
          <template v-if="record && updateTarget">
            <slot name="edit-action" :record="record" :can="props.can" :target="updateTarget">
              <RouterLink v-slot="{ href, navigate }" custom :to="updateTarget">
                <Button type="button" variant="outlined" as="a" v-bind="{ href }" @click="navigate">
                  <template #leading><Icon name="edit" size="base" /></template>
                  {{ props.actionLabels?.edit ?? 'Edit' }}
                </Button>
              </RouterLink>
            </slot>
          </template>
          <template v-if="record && canDelete">
            <slot name="delete-action" :record="record" :can="props.can" :delete-record="deleteAction.run" :delete-state="deleteState">
              <Dialog :open="deleteAction.openKey.value === deleteIdentity" @update:open="deleteAction.setOpen(deleteIdentity, $event)">
                <DialogTrigger as-child>
                  <Button type="button" variant="outlined" tone="error" :disabled="deleteState.disabled">
                    <template #leading><Icon name="delete-bin" size="base" /></template>
                    {{ props.actionLabels?.delete ?? 'Delete' }}
                  </Button>
                </DialogTrigger>
                <DialogContent show-close class="min-w-0 max-h-[95vh]">
                  <DialogHeader>
                    <DialogTitle>Delete record?</DialogTitle>
                    <DialogDescription>This action cannot be undone.</DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <div class="flex w-full justify-end gap-2">
                      <Button type="button" variant="text" :disabled="deleteState.pending" @click="deleteAction.setOpen(deleteIdentity, false)">Cancel</Button>
                      <Button type="button" tone="error" :disabled="deleteState.disabled" @click="removeRecord">Delete</Button>
                    </div>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </slot>
          </template>
          <slot name="controls" v-bind="controls" />
          <p v-if="exportControls.error" role="alert">{{ exportControls.error.message }}</p>
        </template>
      </PageHeader>
    </slot>

    <aside v-if="deleteState.error" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-error-container px-4 py-3 text-sm text-on-error-container">
      <div>
        <p v-if="deleteState.error instanceof WriteRefreshError">Changes saved. The record data could not be refreshed.</p>
        <p v-else>The delete may have completed. Check the record before trying again.</p>
        <p>{{ deleteState.error.message }}</p>
      </div>
      <Button v-if="deleteState.refresh" type="button" variant="text" class="min-w-0 px-3" :disabled="deleteState.refreshing" @click="deleteState.refresh?.()">Retry refresh</Button>
    </aside>

    <slot v-if="!record && loading" name="loading"><LoadingState /></slot>
    <slot v-else-if="!record && error" name="error" :error="error" :refresh="refresh">
      <p role="alert">{{ error.message }}</p>
    </slot>
    <slot v-else-if="!readyProps" name="empty"><p>{{ uiDefaults.notFoundLabel }}</p></slot>
    <template v-else>
      <slot v-if="error" name="read-error" :error="error" :refresh="refresh">
        <p role="alert">{{ error.message }}</p>
      </slot>
      <slot v-if="$slots.body" name="body" v-bind="readyProps" />
      <Card v-else variant="outlined" class="bg-surface-container gap-4 p-0">
        <div class="overflow-x-auto p-3 sm:p-4">
          <DetailFields :record="readyProps.record" :schema="detail.schema" :fields="detail.fields" :labels="detail.labels" :sections="detail.sections" :context="detail.context">
            <template v-for="name in detailSlotNames()" #[name]="slotProps" :key="name">
              <slot :name="name" v-bind="slotProps ?? {}" />
            </template>
          </DetailFields>
        </div>
      </Card>
    </template>
  </section>
  <ExportPreview v-model="exportState.open.value" v-model:target="exportState.target.value" :snapshot="exportState.snapshot.value" :configuration="exportState.configuration.value" :controls="exportControls" @error="exportState.reportError" />
</template>
