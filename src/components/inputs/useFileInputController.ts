import { computed, inject, onBeforeUnmount, reactive, ref, watch, type Ref } from 'vue'
import type { MaybePromise } from '../../contracts/load'
import type { UploadProgress } from '../../contracts/upload'
import type { AssetValue } from '../../assets/contracts'
import { useAssetAdapter } from '../../assets/provider'
import { frameworkAdaptersKey } from '../../adapters/projectAdapters'
import { equalValue } from '../../forms/draft'
import { useFormInputPending } from '../core/useFormInputState'
import type { FileInputMode, FileInputModelValue, FileInputProps } from './fileInput.types'
type Value = File | AssetValue
type ValueRow = { id: string; kind: 'value'; value: Value }
type PendingRow = { id: string; kind: 'pending'; file?: File; stage: 'reading' | 'processing' | 'uploading'; progress?: UploadProgress }
export type FileInputRow = ValueRow | PendingRow | { id: string; kind: 'invalid' }

export interface FileControlOptions<TMode extends FileInputMode, TMulti extends boolean> {
  props: FileInputProps<TMode, TMulti>
  model: Ref<FileInputModelValue<TMode, TMulti> | undefined>
  imageOnly?: boolean
  defaultAccept?: readonly string[]
  defaultMaxSize?: number
  emit: {
    (event: 'validation:touch'): void
    (event: 'validation:error', message: string | undefined): void
  }
}

const imageExtensions = /\.(avif|bmp|gif|heic|heif|jpe?g|png|svg|tiff?|webp)$/i
function isImage(name: string, mime?: string) {
  return mime?.toLowerCase().startsWith('image/') || imageExtensions.test(name)
}

export function useFileInputController<TMode extends FileInputMode, TMulti extends boolean>({
  props, model, emit, imageOnly, defaultAccept = imageOnly ? ['image/*'] : [], defaultMaxSize = 10,
}: FileControlOptions<TMode, TMulti>) {
  const mode = computed(() => props.mode ?? 'asset')
  const multi = computed(() => props.multi ?? false)
  const acceptTypes = computed(() => props.accept ?? defaultAccept)
  const maxFileSize = computed(() => props.maxSize ?? defaultMaxSize)
  const assets = useAssetAdapter({ optional: true })
  const data = inject(frameworkAdaptersKey, null)?.data
  const beginInput = useFormInputPending()
  const rows = ref<FileInputRow[]>([])
  const inputError = ref<string>()
  const invalidModel = computed(() => rows.value.some((row) => row.kind === 'invalid'))
  const values = computed(() => rows.value.flatMap((row) => row.kind === 'value' ? [row.value] : []))
  const operations = new Map<string, () => void>()
  const pendingRows = computed(() => rows.value.filter((row) => row.kind === 'pending'))
  const pending = computed(() => pendingRows.value.length > 0)
  let sequence = 0
  let modelError: string | undefined
  let target: Value[] = []
  const id = () => `file-input-${++sequence}`
  const valueRow = (value: Value, rowId = id()): ValueRow => ({ id: rowId, kind: 'value', value })
  function assetAdapter() {
    if (!assets) throw new Error('[loom] ASSET_ADAPTER_REQUIRED')
    return assets
  }
  if (mode.value === 'asset') assetAdapter()
  function setError(message?: string) {
    inputError.value = message
    emit('validation:error', message)
  }

  function reportError(reason: unknown) {
    let message = reason instanceof Error ? reason.message
      : reason && typeof reason === 'object' && 'message' in reason && typeof reason.message === 'string' ? reason.message
      : String(reason)
    if (mode.value === 'asset' && data) {
      try {
        message = data.normalizeError(reason).message || message
      } catch {}
    }
    setError(message)
  }
  function check({ name, mimeType, size }: Pick<AssetValue, 'name' | 'mimeType' | 'size'>) {
    if (imageOnly && !isImage(name, mimeType)) throw new Error('Choose an image file.')
    const accept = acceptTypes.value
    const mime = mimeType?.trim().toLowerCase() ?? ''
    if (accept.length && !accept.some((entry) => {
      const pattern = entry.trim().toLowerCase()
      if (pattern.startsWith('.')) return name.toLowerCase().endsWith(pattern)
      if (pattern.endsWith('/*')) return mime.startsWith(pattern.slice(0, -1)) || pattern === 'image/*' && isImage(name, mimeType)
      return mime === pattern
    })) throw new Error(`The selected file type is not accepted. Choose ${accept.join(', ')}.`)
    const limit = maxFileSize.value
    if (size !== undefined && size > limit * 1_000_000) throw new Error(`The file exceeds the ${limit} MB limit.`)
  }

  const checkFile = (file: File) => check({ name: file.name, mimeType: file.type, size: file.size })

  function write() {
    target = values.value
    model.value = (multi.value ? target : target[0] ?? null) as FileInputModelValue<TMode, TMulti>
    if (inputError.value !== undefined) emit('validation:error', inputError.value)
    emit('validation:touch')
  }

  function removeRow(rowId: string) {
    rows.value = rows.value.filter((row) => row.id !== rowId)
  }
  function cancelAll() {
    for (const cancel of operations.values()) cancel()
  }
  function start(run: (signal: AbortSignal, row: PendingRow) => Promise<Value | undefined>, file?: File) {
    const row = reactive<PendingRow>({ id: id(), kind: 'pending', stage: file ? 'processing' : 'reading', file })
    const controller = new AbortController()
    const { signal } = controller
    const release = beginInput()
    function finish(cancel = false) {
      if (!operations.delete(row.id)) return
      if (cancel) controller.abort()
      if (cancel || rows.value.some((item) => item.id === row.id && item.kind === 'pending')) removeRow(row.id)
      release()
    }
    const cancelled = new Promise<false>((resolve) => {
      operations.set(row.id, () => { finish(true); resolve(false) })
    })
    rows.value = [...rows.value, row]
    const result = (async () => {
      try {
        const value = await run(signal, row)
        if (!value || signal.aborted) return false
        const next = valueRow(value, row.id)
        rows.value = multi.value ? rows.value.map((item) => item.id === row.id ? next : item) : [next]
        write()
        return true
      } catch (error) {
        if (!signal.aborted) reportError(error)
        return false
      } finally {
        finish()
      }
    })()
    return Promise.race([cancelled, result])
  }
  function processFile(source: File | ((signal: AbortSignal) => MaybePromise<File>)) {
    const local = mode.value === 'file'
    const { destination, upload, transform } = props
    return start(async (signal, row) => {
      let file = typeof source === 'function' ? await source(signal) : source
      if (signal.aborted) return
      if (typeof source === 'function') checkFile(file)
      if (transform) {
        row.file = file
        row.stage = 'processing'
        file = await transform(file, { signal })
        if (signal.aborted) return
        if (!(file instanceof File)) throw new Error('The transform must return a File.')
        checkFile(file)
      }
      if (local) return file
      const adapter = assetAdapter()
      row.file = file
      row.stage = 'uploading'
      const uploaded = await (upload ?? adapter.upload)(file, { destination, signal, onProgress: (progress) => { row.progress = progress } })
      if (signal.aborted) return
      const asset = adapter.read(uploaded)
      if (!asset) throw new Error('The upload returned an invalid asset.')
      check(asset)
      return asset
    }, typeof source === 'function' ? undefined : source)
  }
  const idle = () => !invalidModel.value && (multi.value || !pending.value)
  const capacity = () => (props.limit ?? Infinity) - (multi.value ? values.value.length + pendingRows.value.length : 0)
  const canAdd = computed(() => idle() && capacity() >= 1)

  function acceptFiles(files: readonly File[]) {
    if (props.disabled || !idle() || !files.length) return
    try {
      if (!multi.value && files.length > 1) throw new Error('Select one file at a time.')
      if (files.length > capacity()) throw new Error(`Select no more than ${props.limit} files.`)
      files.forEach(checkFile)
    } catch (error) {
      reportError(error)
      return
    }
    setError()
    if (mode.value === 'file' && !props.transform) {
      rows.value = [...(multi.value ? rows.value : []), ...files.map((file) => valueRow(file))]
      write()
    } else files.forEach((file) => void processFile(file))
  }
  function acquireFile(acquire: (signal: AbortSignal) => MaybePromise<File>) {
    if (props.disabled || !canAdd.value) return Promise.resolve(false)
    setError()
    return processFile(acquire)
  }
  function acquireStoredAsset(acquire: () => MaybePromise<unknown>) {
    if (props.disabled || mode.value !== 'asset' || !idle()) return Promise.resolve(false)
    if (capacity() < 1) {
      setError(`Select no more than ${props.limit} files.`)
      return Promise.resolve(false)
    }
    setError()
    return start(async (signal) => {
      const value = await acquire()
      if (signal.aborted || props.disabled) return
      const asset = assetAdapter().read(value)
      if (!asset) throw new Error('Invalid asset value.')
      check(asset)
      return asset
    })
  }

  function remove(rowId: string) {
    if (props.disabled || invalidModel.value) return
    const cancel = operations.get(rowId)
    if (cancel) return cancel()
    if (!rows.value.some((row) => row.id === rowId)) return
    removeRow(rowId)
    write()
  }

  function clear(invalidOnly = false) {
    if (props.disabled) return
    cancelAll()
    rows.value = invalidOnly ? rows.value.filter((row) => row.kind !== 'invalid') : []
    modelError = undefined
    setError()
    write()
  }

  function reorder(ids: readonly string[]) {
    if (props.disabled || invalidModel.value || pending.value || !multi.value) return
    const byId = new Map(rows.value.map((row) => [row.id, row]))
    const next = ids.flatMap((rowId) => byId.get(rowId) ?? [])
    if (new Set(next).size !== rows.value.length || next.length !== rows.value.length) return
    rows.value = next
    write()
  }

  function syncModel(value: unknown) {
    const parsed: Value[] = []
    const local = mode.value === 'file'
    let error: string | undefined
    try {
      if (value != null && Array.isArray(value) !== multi.value) {
        error = multi.value ? 'This field requires an array value.' : 'This field requires one value.'
      } else if (value != null) {
        for (const candidate of Array.isArray(value) ? value : [value]) {
          const item = local ? candidate instanceof File ? candidate : null : assetAdapter().read(candidate)
          if (item && (!imageOnly || isImage(item.name, item instanceof File ? item.type : item.mimeType))) parsed.push(item)
          else error = local ? 'The value does not match file mode.' : 'Invalid asset value.'
        }
      }
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
      parsed.length = 0
    }
    if (error === modelError && equalValue(parsed, target)) return
    cancelAll()
    target = parsed
    modelError = error
    rows.value = parsed.map((item) => valueRow(item))
    if (error) rows.value.push({ id: id(), kind: 'invalid' })
    setError(error)
  }

  watch(model, syncModel, { immediate: true, flush: 'sync' })
  watch([mode, multi, acceptTypes, maxFileSize, () => props.limit, () => props.transform, () => props.upload, () => props.destination], () => {
    cancelAll()
    if (!modelError) setError()
    syncModel(model.value)
  }, { flush: 'sync' })
  watch(() => props.error, (next, previous) => { if (previous && !next) inputError.value = undefined }, { flush: 'sync' })
  onBeforeUnmount(cancelAll)
  return {
    mode, multi, acceptTypes, maxFileSize, rows, values, pendingRows, pending, canAdd, inputError, invalidModel, acceptFiles, acquireFile, acquireStoredAsset,
    remove, clear: () => clear(), clearInvalid: () => clear(true), reorder, reportError,
    assetPreview: (asset: AssetValue) => assets?.preview(asset),
  }
}
