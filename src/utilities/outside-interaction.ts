import { DEFAULT_ALLOWED_OUTSIDE_SELECTORS } from '@southneuhof/loom-m3-core'

export const LOOM_OUTSIDE_INTERACTION_SELECTORS: readonly string[] = [
  '.tox',
  '.tox-tinymce-aux',
  '[data-mce-bogus]',
  ...DEFAULT_ALLOWED_OUTSIDE_SELECTORS,
  '.dp__menu',
  '.dp__overlay',
]
