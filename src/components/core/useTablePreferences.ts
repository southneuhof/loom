import { computed, onBeforeUnmount, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

type ColumnSizes = Record<string, number>
type PreferenceChannels = { visibility: () => boolean; sizing: () => boolean }

function storageKey(namespace: string | undefined, name: string) {
  return namespace ? `is-framework:${namespace}:table:${name}` : undefined
}

function read(key: string | undefined): unknown {
  if (!key || typeof window === 'undefined') return undefined
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? 'null')
  } catch {
    return undefined
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function useTablePreferences(
  namespace: MaybeRefOrGetter<string | undefined>,
  fieldKeys: MaybeRefOrGetter<readonly string[]>,
  minWidth: MaybeRefOrGetter<number>,
  channels?: PreferenceChannels,
) {
  const sizes = ref<ColumnSizes>({})
  const visibleKeys = ref<string[]>([])
  const sizeKey = () => storageKey(channels?.sizing() === false ? undefined : toValue(namespace), 'column-sizes')
  const visibleKey = () => storageKey(channels?.visibility() === false ? undefined : toValue(namespace), 'visible-columns')
  const keySignature = computed(() => JSON.stringify(toValue(fieldKeys)))
  let pending: { timer: ReturnType<typeof setTimeout>; key: string; payload: string } | undefined

  function cancelVisibleWrite() {
    if (!pending) return
    clearTimeout(pending.timer)
    pending = undefined
  }

  function flushVisibleWrite() {
    if (!pending) return
    const { key, payload } = pending
    cancelVisibleWrite()
    window.localStorage.setItem(key, payload)
  }

  watch([visibleKey, () => channels?.visibility() !== false && keySignature.value], () => {
    flushVisibleWrite()
    if (channels?.visibility() === false) return
    const keys = toValue(fieldKeys)
    const stored = read(visibleKey())
    const { visible, known } = isObject(stored) ? stored : {}
    visibleKeys.value = Array.isArray(visible) && Array.isArray(known)
      ? keys.filter((key) => !known.includes(key) || visible.includes(key))
      : [...keys]
  }, { immediate: true })

  watch([sizeKey, () => channels?.sizing() !== false && keySignature.value, () => channels?.sizing() !== false && toValue(minWidth)], () => {
    if (channels?.sizing() === false) return
    const stored = read(sizeKey())
    const next: ColumnSizes = {}
    if (isObject(stored)) {
      for (const key of toValue(fieldKeys)) {
        const width = Object.hasOwn(stored, key) ? stored[key] : undefined
        if (typeof width === 'number' && Number.isFinite(width) && width >= toValue(minWidth)) next[key] = width
      }
    }
    sizes.value = next
  }, { immediate: true })

  function setVisible(next: readonly string[]) {
    const keys = toValue(fieldKeys)
    visibleKeys.value = keys.filter((key) => next.includes(key))
    const key = visibleKey()
    if (!key || typeof window === 'undefined') return
    if (pending && pending.key !== key) flushVisibleWrite()
    cancelVisibleWrite()
    pending = {
      timer: setTimeout(flushVisibleWrite, 200),
      key,
      payload: JSON.stringify({ known: keys, visible: visibleKeys.value }),
    }
  }

  function setSizes(next: ColumnSizes) {
    sizes.value = next
    const key = sizeKey()
    if (key && typeof window !== 'undefined') window.localStorage.setItem(key, JSON.stringify(next))
  }

  function resetColumns() {
    cancelVisibleWrite()
    if (typeof window !== 'undefined') {
      for (const key of [sizeKey(), visibleKey()]) {
        if (key) window.localStorage.removeItem(key)
      }
    }
    sizes.value = {}
    visibleKeys.value = [...toValue(fieldKeys)]
  }

  onBeforeUnmount(flushVisibleWrite)
  return { sizes, visibleKeys, setSizes, setVisible, resetColumns }
}
