import { computed, ref, type Ref } from 'vue'
import { useDropZone } from '@vueuse/core'
import type { UploadProgress } from '../../contracts/upload'
import { useOptionalFileManager } from '../../file-manager/provider'
import type { FileInputMode, FileInputModelValue, FileInputProps } from './fileInput.types'
import { useFileInputController } from './useFileInputController'

function useFileAcquisition(options: {
  disabled: () => boolean
  acceptFiles: (files: readonly File[]) => void
}) {
  const input = ref<HTMLInputElement>()
  const dropZone = ref<HTMLElement>()
  const { isOverDropZone } = useDropZone(dropZone, (files) => {
    if (!options.disabled() && files?.length) options.acceptFiles(files)
  })

  function handleInputChange(event: Event): void {
    if (!(event.currentTarget instanceof HTMLInputElement)) return
    const target = event.currentTarget
    if (!options.disabled()) options.acceptFiles(Array.from(target.files ?? []))
    target.value = ''
  }

  function handleDrop(event: DragEvent): void {
    event.preventDefault()
    if (options.disabled() || !event.dataTransfer) return
    options.acceptFiles(Array.from(event.dataTransfer.files))
  }

  function openPicker(): void {
    if (!options.disabled()) input.value?.click()
  }

  return { input, dropZone, isOverDropZone, handleInputChange, handleDrop, openPicker }
}

export function useUploadInput<TMode extends FileInputMode, TMulti extends boolean>(options: {
  props: FileInputProps<TMode, TMulti>
  model: Ref<FileInputModelValue<TMode, TMulti> | undefined>
  imageOnly?: boolean
  validationError: (message: string | undefined) => void
  validationTouch: () => void
}) {
  const { props, model, imageOnly, validationError, validationTouch } = options
  const fileManager = useOptionalFileManager()
  const mode = () => props.mode ?? 'asset'
  const multi = computed(() => props.multi ?? false)
  const acceptTypes = computed(() => props.accept ?? (imageOnly ? ['image/*'] : []))
  const maxFileSize = computed(() => props.maxSize ?? 10)
  const controller = useFileInputController({
    mode,
    multi: () => multi.value,
    accept: () => acceptTypes.value,
    maxSize: () => maxFileSize.value,
    limit: () => props.limit,
    disabled: () => props.disabled ?? false,
    imageOnly,
    destination: () => props.destination,
    transform: () => props.transform,
    upload: () => props.upload,
    modelValue: () => model.value,
    setModelValue: (value) => { model.value = value as FileInputModelValue<TMode, TMulti> },
    error: () => props.error,
    validationError,
    validationTouch,
  })
  const canChoose = computed(() => !props.disabled && controller.canAdd.value)
  const acquisition = useFileAcquisition({
    disabled: () => Boolean(props.disabled) || controller.invalidModel.value,
    acceptFiles: controller.acceptFiles,
  })
  const canBrowse = computed(() => Boolean(fileManager) && mode() === 'asset')
  const pickerOpen = ref(false)

  return {
    controller,
    acquisition,
    multi,
    acceptTypes,
    maxFileSize,
    canAdd: controller.canAdd,
    canBrowse,
    pickerOpen,
    openDevicePicker: () => { if (canChoose.value) acquisition.openPicker() },
    openFileManager: () => { if (canChoose.value && canBrowse.value) pickerOpen.value = true },
  }
}

export function progressPercentage(progress?: UploadProgress): number | undefined {
  if (!progress?.total || progress.total <= 0) return undefined
  return Math.min(100, Math.max(0, Math.round((progress.loaded / progress.total) * 100)))
}
