<script setup lang="ts">
import { computed } from 'vue'
import IframePreviewDialog from '../composites/IframePreviewDialog.vue'
import type { AssetValue } from '../../assets/contracts'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { useAssetAdapter } from '../../assets/provider'
import Icon, { type RemixIconName } from '../base/Icon.vue'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@southneuhof/loom-m3-vue'

const props = withDefaults(defineProps<{
  filename?: string
  ext?: string
  url?: string
  asset?: AssetValue | null
  action?: { label: string; action: () => void | Promise<void> }
  style?: 'card' | 'link'
  icon?: RemixIconName
}>(), { style: 'card', icon: 'file' })

const previewableExtensions = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp'])
const getFileExtension = (name: string) => {
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase()
}

const uiDefaults = useFrameworkUiDefaults()
const assets = useAssetAdapter({ optional: true })
const file = computed(() => {
  if (props.asset === undefined) {
    return {
      filename: props.filename,
      url: props.url,
      extension: props.ext ?? getFileExtension(props.filename || props.url || ''),
      invalid: false,
    }
  }
  if (props.filename !== undefined || props.ext !== undefined || props.url !== undefined) {
    throw new Error('[loom] ASSET_PREVIEW_SOURCE_CONFLICT')
  }
  if (!assets) throw new Error('[loom] ASSET_ADAPTER_REQUIRED')
  if (props.asset === null) return { filename: undefined, url: undefined, extension: '', invalid: false }
  const asset = assets.read(props.asset)
  if (!asset) return { filename: undefined, url: undefined, extension: '', invalid: true }
  return {
    filename: asset.name,
    url: assets.preview(asset).imageURL,
    extension: getFileExtension(asset.name),
    invalid: false,
  }
})

const isPreviewable = computed(() => previewableExtensions.has(file.value.extension))
</script>

<template>
  <p v-if="file.invalid" role="alert" class="text-sm text-error">Invalid asset value.</p>
  <div v-else-if="props.style === 'card'" class="flex max-w-max flex-row items-center gap-4 rounded-md p-4 outline outline-1 outline-outline/[24%]">
    <Icon :name="props.icon"></Icon>
    <div>
      <div class="text-sm">{{ file.filename || file.url?.split('/').pop() }}</div>
      <div class="flex flex-row items-center gap-2">
        <template v-if="file.url">
          <div class="flex flex-row gap-4">
            <a :href="file.url" target="_blank" rel="noopener noreferrer" class="cursor-pointer text-sm text-primary">Download <Icon name="download" size="sm"></Icon></a>
          </div>
          <div class="h-[12px] w-[1px] bg-outline/[24%]"></div>
          <template v-if="isPreviewable">
            <IframePreviewDialog :url="file.url" :title="file.filename">
              <template #trigger>
                <button class="cursor-pointer text-sm text-primary">Preview <Icon name="eye" size="sm"></Icon></button>
              </template>
            </IframePreviewDialog>
          </template>
          <template v-else>
            <TooltipProvider :delay-duration="300">
              <Tooltip>
                <TooltipTrigger as-child>
                  <p class="text-sm text-muted">Preview <Icon name="eye" size="sm"></Icon></p>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{{ uiDefaults.previewUnavailableLabel }}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </template>
        </template>
        <template v-if="props.action">
          <div class="h-[12px] w-[1px] bg-outline/[24%]"></div>
          <button type="button" @click="() => props.action?.action()" class="text-sm text-primary">{{ props.action?.label }}</button>
        </template>
      </div>
    </div>
  </div>
  <a v-else :href="file.url" class="flex items-center gap-1 whitespace-nowrap text-info" target="_blank" rel="noopener noreferrer">
    <Icon :name="props.icon"></Icon>
    <span class="max-w-[150px] overflow-hidden text-ellipsis underline">{{ file.filename }}</span>
  </a>
</template>
