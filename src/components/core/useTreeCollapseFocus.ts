import { nextTick, watch } from 'vue'

export function useTreeCollapseFocus(getHierarchy: () => {
  expandedKeys: readonly string[]
  parentKeys: ReadonlyMap<string, string | null>
} | undefined) {
  const treeRows = new WeakMap<HTMLTableRowElement, { key: string; footer: boolean }>()
  function registerTreeRow(element: unknown, key: string, footer: boolean) {
    if (element instanceof HTMLTableRowElement) treeRows.set(element, { key, footer })
  }

  const disclosureElements = new Map<string, HTMLButtonElement>()
  function setDisclosureElement(key: string, element: unknown) {
    const root = element && typeof element === 'object' && '$el' in element ? Reflect.get(element, '$el') : element
    if (root instanceof HTMLButtonElement) disclosureElements.set(key, root)
    else disclosureElements.delete(key)
  }

  watch(
    () => getHierarchy()?.expandedKeys,
    (nextKeys, previousKeys) => {
      const hierarchy = getHierarchy()
      if (!hierarchy || !nextKeys || !previousKeys || typeof document === 'undefined') return
      const active = document.activeElement
      if (!(active instanceof HTMLElement)) return
      let row = active.closest('tr')
      while (row && !treeRows.has(row)) row = row.parentElement?.closest('tr') ?? null
      const focusedRow = row && treeRows.get(row)
      if (!focusedRow) return

      const next = new Set(nextKeys)
      const previous = new Set(previousKeys)
      let candidate = focusedRow.footer ? focusedRow.key : hierarchy.parentKeys.get(focusedRow.key) ?? null
      let target: string | undefined
      while (candidate !== null) {
        if (previous.has(candidate) && !next.has(candidate)) {
          let visible = true
          let parent = hierarchy.parentKeys.get(candidate) ?? null
          while (parent !== null) {
            if (!next.has(parent)) {
              visible = false
              break
            }
            parent = hierarchy.parentKeys.get(parent) ?? null
          }
          if (visible) {
            target = candidate
            break
          }
        }
        candidate = hierarchy.parentKeys.get(candidate) ?? null
      }
      if (target) {
        const targetKey = target
        void nextTick(() => {
          if (!active.isConnected) disclosureElements.get(targetKey)?.focus()
        })
      }
    },
    { flush: 'pre' }
  )

  return { registerTreeRow, setDisclosureElement }
}
