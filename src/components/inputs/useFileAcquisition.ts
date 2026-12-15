import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useDropZone } from '@vueuse/core'
import type { UploadProgress } from '../../contracts/upload'
import { useOptionalFileManager } from '../../file-manager/provider'
import type { FileInputMode } from './fileInput.types'
import { useFileInputController, type FileControlOptions } from './useFileInputController'

export function useUploadInput<TMode extends FileInputMode, TMulti extends boolean>(options: FileControlOptions<TMode, TMulti>) {
  const { props } = options
  const fileManager = useOptionalFileManager()
  const controller = useFileInputController(options)
  const { mode, multi, acceptTypes, maxFileSize } = controller
  const canChoose = computed(() => !props.disabled && controller.canAdd.value)
  const showSource = computed(() => controller.canAdd.value && (multi.value || controller.rows.value.length === 0))
  const displayRows = computed(() => controller.rows.value.map(row =>
    row.kind === 'pending' ? { ...row, percent: progressPercentage(row.progress) } : row,
  ))
  const pendingRows = computed(() => displayRows.value.filter(row => row.kind === 'pending'))
  const fileInput = ref<HTMLInputElement>()
  const dropZone = ref<HTMLElement>()
  const { isOverDropZone } = useDropZone(dropZone, (files) => { if (files) controller.acceptFiles(files) })
  const canBrowse = computed(() => Boolean(fileManager) && mode.value === 'asset')
  const pickerOpen = ref(false)
  const device = {
    label: 'Upload from device', icon: 'upload-cloud',
    select: () => { if (canChoose.value) fileInput.value?.click() },
  }
  const manager = {
    label: 'Choose from file manager', icon: 'folder-2',
    select: () => { if (canChoose.value && canBrowse.value) pickerOpen.value = true },
  }
  const sourceActions = computed(() => canBrowse.value ? [device, manager] : [device])

  function handleInputChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    controller.acceptFiles(Array.from(input.files ?? []))
    input.value = ''
  }

  return {
    controller, fileInput, dropZone, isOverDropZone, handleInputChange, multi, acceptTypes, maxFileSize,
    showSource, displayRows, pendingRows, canChoose, canBrowse, pickerOpen, sourceActions,
    handleDrop(event: DragEvent) {
      event.preventDefault()
      if (event.dataTransfer) controller.acceptFiles(Array.from(event.dataTransfer.files))
    },
  }
}

function progressPercentage(progress?: UploadProgress): number | undefined {
  if (!progress?.total || progress.total <= 0) return undefined
  return Math.min(100, Math.max(0, Math.round((progress.loaded / progress.total) * 100)))
}

export function useFileObjectUrls(files: () => readonly File[]) {
  const urls = shallowRef(new Map<File, string>())
  watch(files, (next) => {
    const current = new Map<File, string>()
    for (const file of new Set(next)) {
      try {
        current.set(file, urls.value.get(file) ?? URL.createObjectURL(file))
      } catch {
        continue
      }
    }
    for (const [file, url] of urls.value) if (!current.has(file)) URL.revokeObjectURL(url)
    urls.value = current
  }, { immediate: true, flush: 'sync' })
  onBeforeUnmount(() => { for (const url of urls.value.values()) URL.revokeObjectURL(url) })
  return (file: File) => urls.value.get(file)
}

export function canvasFile(canvas: HTMLCanvasElement, name: string, error: string): Promise<File> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(new File([blob], name, { type: 'image/png' }))
    else reject(new Error(error))
  }, 'image/png'))
}
