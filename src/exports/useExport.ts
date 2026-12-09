import { computed, nextTick, onBeforeUnmount, ref, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { downloadXlsx, print } from '@southneuhof/spool'
import type { ExportControls, ExportOptions, ExportFormat } from './contracts'

export function useExport<TSnapshot>(options: {
  available: MaybeRefOrGetter<boolean>
  hasDownloads?: MaybeRefOrGetter<boolean>
  source?: MaybeRefOrGetter<unknown>
  configuration: MaybeRefOrGetter<ExportOptions>
  prepare(signal: AbortSignal): Promise<TSnapshot>
}) {
  const open = ref(false)
  const target = shallowRef<HTMLElement>()
  const snapshot = shallowRef<TSnapshot>()
  const pending = ref(0)
  const error = shallowRef<Error>()
  const configuration = shallowRef<ExportOptions>({})
  let source = new AbortController()
  let queue = Promise.resolve()
  const formats = computed<readonly ExportFormat[]>(() => toValue(options.configuration).formats ?? ['xlsx', 'pdf'])
  const available = computed(() => toValue(options.available) && (formats.value.length > 0 || Boolean(toValue(options.hasDownloads))))

  async function prepare(signal: AbortSignal, reload = false) {
    if (reload || snapshot.value === undefined) {
      const config = { ...toValue(options.configuration) }
      const value = await options.prepare(signal)
      signal.throwIfAborted()
      configuration.value = config
      snapshot.value = value
      await nextTick()
      signal.throwIfAborted()
    }
    if (!target.value) throw new Error('[loom] Export template is not ready.')
    return target.value
  }

  function reportError(cause: unknown) {
    error.value = cause instanceof Error ? cause : new Error(String(cause))
  }

  function run(operation: (signal: AbortSignal) => Promise<void> | void): Promise<void> {
    if (!available.value) return Promise.resolve()
    const { signal } = source
    pending.value += 1
    const command = queue.then(async () => {
      if (signal.aborted || !available.value) return
      error.value = undefined
      try {
        await operation(signal)
      } catch (cause) {
        if (!signal.aborted) reportError(cause)
      }
    }).finally(() => {
      if (signal === source.signal) pending.value -= 1
    })
    queue = command
    return command
  }

  function output(format: ExportFormat) {
    if (!formats.value.includes(format)) return Promise.resolve()
    return run(async (signal) => {
      const element = await prepare(signal)
      const { orientation, filename, styles } = configuration.value
      if (format === 'pdf') await print({ target: element, orientation, title: filename, styles, signal })
      else await downloadXlsx(element, { orientation, filename, styles })
    })
  }

  const controls = computed<ExportControls>(() => ({
    available: available.value,
    disabled: pending.value > 0 || !available.value,
    pending: pending.value > 0,
    error: error.value,
    formats: formats.value,
    openPreview: () => run(async (signal) => {
      await prepare(signal, true)
      open.value = true
    }),
    printPdf: () => output('pdf'),
    downloadXlsx: () => output('xlsx'),
    runDownload: run,
  }))

  watch([() => toValue(options.source), available], () => {
    source.abort()
    source = new AbortController()
    queue = Promise.resolve()
    pending.value = 0
    snapshot.value = undefined
    error.value = undefined
    if (!available.value) open.value = false
    else if (open.value) void controls.value.openPreview()
  }, { deep: true })

  onBeforeUnmount(() => source.abort())
  return { controls, open, target, snapshot, configuration, reportError }
}
