const allowedOutsideInteraction = '.tox, .tox-tinymce-aux, [data-mce-bogus], [data-reka-popper-content-wrapper], [data-reka-menu-content], .dp__menu, .dp__overlay'

export function preserveOutsideInteraction(event: CustomEvent<{ originalEvent: Event }>) {
  const target = event.detail.originalEvent.target ?? event.target
  const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null
  if (element?.closest(allowedOutsideInteraction)) event.preventDefault()
}
