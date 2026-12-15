import type { PropType } from 'vue'
import { commonProps } from './commonprops'

export const datepickerTeleportProp = {
  type: [Boolean, String, Object] as PropType<boolean | string | HTMLElement>,
  default: true,
}

export const periodProps = {
  ...commonProps,
  locale: { type: String, default: 'id-ID' },
  inline: Boolean,
  defaultToCurrent: Boolean,
  placeholder: String,
  teleport: datepickerTeleportProp,
}
