<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { ManagedAsset } from './contracts'
import { useFileManager } from './provider'
import { useDirectoryList } from './useDirectoryList'
import { Button } from '@southneuhof/loom-m3-vue'
import { useFrameworkUiDefaults } from '../defaults/uiDefaults'
import LoadingState from '../components/base/LoadingState.vue'

const props = withDefaults(defineProps<{ accept?: (asset: ManagedAsset) => boolean }>(), {
  accept: (asset: ManagedAsset) => asset.kind === 'file',
})
const emit = defineEmits<{ select: [asset: ManagedAsset]; cancel: [] }>()
const provider = useFileManager()
const { assets, loading, error, load } = useDirectoryList(provider.operations)
const uiDefaults = useFrameworkUiDefaults()
const requestedParent = ref<string | null>(provider.root)

function openFolder(parentId: string | null) {
  requestedParent.value = parentId
  return load(parentId)
}
onMounted(() => openFolder(requestedParent.value))
</script>

<template>
  <div class="flex min-h-64 flex-col gap-3">
    <LoadingState v-if="loading" :label="uiDefaults.loadingLabel" />
    <p v-else-if="error" role="alert">{{ error }} <button type="button" @click="openFolder(requestedParent)">{{ uiDefaults.retryLabel }}</button></p>
    <div v-else class="grid gap-2">
      <button v-for="asset in assets" :key="asset.id" type="button" class="rounded-lg p-3 text-left outline outline-1 outline-outline/[24%]" @click="asset.kind === 'folder' ? openFolder(asset.id) : props.accept(asset) && emit('select', asset)">
        {{ asset.name }}
      </button>
    </div>
    <Button variant="text" type="button" @click="emit('cancel')">{{ uiDefaults.cancelLabel }}</Button>
  </div>
</template>
