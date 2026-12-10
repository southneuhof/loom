import { useResizeObserver } from '@vueuse/core'
import { ref, watch } from 'vue'

export function useScrollOverflow() {
  const scrollContainer = ref<HTMLElement>()
  const tableElement = ref<HTMLTableElement>()
  const canScrollLeft = ref(false)
  const canScrollRight = ref(false)

  function updateScrollOverflow() {
    const container = scrollContainer.value
    const scrollLeft = container?.scrollLeft ?? 0
    const maxScroll = container ? container.scrollWidth - container.clientWidth : 0
    canScrollLeft.value = scrollLeft > 1
    canScrollRight.value = maxScroll > 1 && scrollLeft < maxScroll - 1
  }

  useResizeObserver([scrollContainer, tableElement], updateScrollOverflow)
  watch([scrollContainer, tableElement], updateScrollOverflow, { flush: 'post' })

  return { scrollContainer, tableElement, canScrollLeft, canScrollRight, updateScrollOverflow }
}
