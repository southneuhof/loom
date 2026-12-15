<script setup lang="ts">
import { ref, watch } from 'vue'
import type { AssetValue } from '../../../../assets/contracts'
import { commonProps } from '../../../inputs/commonprops'
import { useFileInputController } from '../../../inputs/useFileInputController'
import { useFileManager } from '../../../../file-manager/provider'
import { useFormInputPending } from '../../../core/useFormInputState'
import BaseInput from '../../../inputs/BaseInput.vue'
import { Button } from '@southneuhof/loom-m3-vue'
import FileManagerPickerDialog from '../../../../file-manager/FileManagerPickerDialog.vue'

const props = defineProps({ ...commonProps, multi: Boolean })
const modelValue = defineModel<AssetValue | AssetValue[] | null>()
const emit = defineEmits<{
  (event: 'validation:touch'): void
  (event: 'validation:error', message: string | undefined): void
}>()
const provider = useFileManager()
const beginInput = useFormInputPending()
const resolvedNames = ref<string[]>([])
const hydrationError = ref<string>()
const controller = useFileInputController<'asset', boolean>({ props, model: modelValue, emit, defaultMaxSize: Infinity })
watch(() => controller.values.value.filter(value => 'kind' in value), async (values, previous, cleanup) => {
  if (previous && values.length === previous.length && values.every((value, index) => value === previous[index])) return
  hydrationError.value = undefined
  resolvedNames.value = []
  if (!values.length) return
  const release = beginInput()
  let current = true
  cleanup(() => { current = false; release() })
  try {
    const assets = await Promise.all(values.map(value => provider.values.fromModel(value)))
    if (current) resolvedNames.value = assets.flatMap(asset => asset ? [asset.name] : [])
  } catch (error) {
    if (!current) return
    hydrationError.value = error instanceof Error ? error.message : String(error)
    emit('validation:error', hydrationError.value)
  } finally {
    release()
  }
}, { immediate: true })
</script>

<template>
  <BaseInput v-bind="props" :error="controller.inputError.value || hydrationError || props.error" v-slot="{ controlBindings }">
    <FileManagerPickerDialog title="Choose file" :disabled="props.disabled" :acquire="controller.acquireStoredAsset">
      <template #trigger><Button v-bind="controlBindings" type="button">{{ resolvedNames.join(', ') || 'Choose file' }}</Button></template>
    </FileManagerPickerDialog>
  </BaseInput>
</template>
