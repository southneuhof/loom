<script setup lang="ts" generic="TMode extends FileInputMode = 'asset', TMulti extends boolean = false">
import { computed, defineAsyncComponent } from 'vue'
import type { FileInputMode, FileInputModelValue, ImageInputProps } from './fileInput.types'
import type { FileInputRow } from './useFileInputController'
import { progressPercentage, useUploadInput } from './useFileAcquisition'
import { useFieldAttrs } from './useFieldAttrs'
import FileManagerPickerDialog from '../../file-manager/FileManagerPickerDialog.vue'
import { useFileObjectUrls } from './useFileObjectUrls'
import ImagePreview from '../base/ImagePreview.vue'
import BaseInput from './BaseInput.vue'
import {
  Button,
  IconButton,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from '@southneuhof/loom-m3-vue'
import StatusChip from '../base/StatusChip.vue'
import Icon from '../base/Icon.vue'
import Loader from '../base/Loader.vue'

defineOptions({ inheritAttrs: false })

const Draggable = defineAsyncComponent(() => import('vuedraggable'))

const props = defineProps<ImageInputProps<TMode, TMulti>>()
const modelValue = defineModel<FileInputModelValue<TMode, TMulti>>()
const emit = defineEmits<{
  (event: 'validation:touch'): void
  (event: 'validation:error', message: string | undefined): void
}>()
const { fieldProps, nativeAttrs } = useFieldAttrs(props)
const {
  controller, acquisition, multi, acceptTypes, maxFileSize, canAdd, canBrowse, pickerOpen,
  openDevicePicker, openFileManager,
} = useUploadInput({
  props,
  model: modelValue,
  imageOnly: true,
  validationError: (message) => emit('validation:error', message),
  validationTouch: () => emit('validation:touch'),
})
const { input: fileInput, dropZone, isOverDropZone, handleInputChange, handleDrop } = acquisition
const { rows, inputError, invalidModel, pending } = controller
const imageRows = computed<Extract<FileInputRow, { kind: 'value' }>[]>({
  get: () => rows.value.filter((row): row is Extract<FileInputRow, { kind: 'value' }> => row.kind === 'value'),
  set: (rows) => controller.reorder(rows.map((row) => row.id)),
})
const localFiles = computed(() => controller.values.value.flatMap((value) => value.kind === 'file' ? [value.file] : []))
const objectUrl = useFileObjectUrls(() => localFiles.value)

function allowMove(): boolean {
  return !props.disabled && !controller.invalidModel.value && !controller.pending.value && multi.value
}

</script>

<template>
  <BaseInput
    v-bind="fieldProps()"
    :error="props.error || inputError || ''"
    v-slot="{ controlBindings }"
  >
    <div class="flex flex-col gap-4">
      <div v-if="invalidModel" class="flex items-center gap-3 rounded-md bg-error-container p-3 text-on-error-container">
        <Button type="button" variant="text" :disabled="props.disabled" @click="controller.clearInvalid">Remove invalid value</Button>
      </div>
      <Button v-if="inputError && !invalidModel" type="button" variant="text" :disabled="props.disabled" @click="controller.clear">
        Clear image selection
      </Button>
      <div class="flex flex-col gap-2">
        <div v-if="!props.disableInformation" class="flex flex-col gap-2">
          <div v-if="multi || imageRows.length === 0">
            <div class="font-bold text-tertiary">Upload image</div>
            <div class="text-sm text-muted">Maximum file size {{ maxFileSize }} MB</div>
            <div v-if="props.limit !== undefined" class="text-sm text-muted">Up to {{ props.limit }} images</div>
            <div v-if="props.additionalInfo" class="mt-2"><StatusChip color="info">{{ props.additionalInfo }}</StatusChip></div>
          </div>
          <div v-else class="font-semibold text-tertiary">{{ imageRows.length }} {{ imageRows.length === 1 ? 'image' : 'images' }} selected</div>
        </div>
        <div class="flex flex-row items-center gap-4">
          <Draggable v-if="imageRows.length" v-model="imageRows" :move="allowMove" item-key="id" class="flex flex-row items-center gap-4">
            <template #item="{ element }">
              <div
                class="m3-state-layer w-fit cursor-move rounded-xl"
                @dragover.prevent
                @drop="handleDrop"
              >
                <ImagePreview :image-u-r-l="element.value.kind === 'file' ? objectUrl(element.value.file) : undefined" :thumbnail-u-r-l="element.value.kind === 'file' ? objectUrl(element.value.file) : undefined" :asset="element.value.kind === 'asset' ? element.value.asset : undefined" class="h-40 w-40">
                  <template #actions>
                    <IconButton variant="filled" tone="error" ariaLabel="Remove image" :disabled="props.disabled || invalidModel" type="button" @click="controller.remove(element.id)">
                      <Icon name="delete-bin" />
                    </IconButton>
                  </template>
                  <template #image-description>{{ element.value.kind === 'file' ? element.value.file.name : element.value.asset.name }}</template>
                </ImagePreview>
              </div>
            </template>
          </Draggable>
          <div v-for="row in rows.filter((item) => item.kind === 'pending')" :key="row.id" v-bind="{ 'data-testid': 'file-upload-progress' }" class="relative flex h-40 w-40 flex-col items-center justify-center gap-2 rounded-xl outline-dashed outline-2 outline-outline">
            <Loader />
            <p role="status" aria-live="polite" class="text-xs">{{ row.stage === 'uploading' ? 'Uploading...' : 'Processing...' }}</p>
            <span v-if="progressPercentage(row.progress) != null" class="text-xs">{{ progressPercentage(row.progress) }}%</span>
            <IconButton variant="filled" type="button" tone="error" ariaLabel="Remove pending image" :disabled="props.disabled" @click="controller.remove(row.id)">
              <Icon name="delete-bin" />
            </IconButton>
          </div>
          <Menu v-if="canAdd && (multi || rows.length === 0)">
            <MenuTrigger as-child :disabled="props.disabled || invalidModel">
              <button
                ref="dropZone"
                type="button"
                :disabled="props.disabled || invalidModel"
                aria-label="Choose image source"
                class="m3-state-layer relative flex h-40 w-40 items-center justify-center rounded-xl outline-dashed outline-2 outline-outline-variant"
                :data-dragging="isOverDropZone"
                :class="{ 'outline-primary/[33%] [--md-state-layer-color:var(--md-sys-color-primary)]': isOverDropZone }"
                @dragover.prevent
              >
                <Icon name="image-add" size="2xl" class="text-on-surface" />
                <div class="absolute left-0 top-0 h-full w-full">
                <div v-if="pending" class="absolute h-40 w-40 rounded-xl bg-surface-container-high/50" />
                </div>
              </button>
            </MenuTrigger>
            <MenuContent align="start" :side-offset="4">
              <MenuItem :disabled="props.disabled || !canAdd" @select="openDevicePicker">
                <template #leading><Icon name="upload-cloud" size="sm" /></template>
                Upload from device
              </MenuItem>
              <MenuItem v-if="canBrowse" :disabled="props.disabled || !canAdd" @select="openFileManager">
                <template #leading><Icon name="folder-2" size="sm" /></template>
                Choose from file manager
              </MenuItem>
            </MenuContent>
          </Menu>
          <input
            v-bind="{ ...nativeAttrs(), ...controlBindings, required: false }"
            ref="fileInput"
            type="file"
            hidden
            :disabled="props.disabled || invalidModel || !canAdd"
            :multiple="multi"
            :accept="acceptTypes.join(',') || undefined"
            class="rounded-md p-2"
            @change="handleInputChange"
          />
        </div>
      </div>
    </div>
  </BaseInput>
  <FileManagerPickerDialog
    v-if="canBrowse"
    v-model:open="pickerOpen"
    title="Choose image"
    :accept="(asset) => asset.kind === 'file' && Boolean(asset.mimeType?.startsWith('image/'))"
    :acquire="controller.acquireStoredAsset"
  />
</template>
