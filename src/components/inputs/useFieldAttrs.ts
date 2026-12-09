import { useAttrs, useId, type AriaAttributes } from 'vue'
import type { BaseInputControlBindings } from '../../contracts/formControlBindings'
import type { TextInputNativeAttributes } from './textInput.types'

type FieldProps = {
  label?: string
  helperMessage?: string
  error?: string
  disabled?: boolean
  required?: boolean
  id?: string
  ariaDescribedby?: AriaAttributes['aria-describedby']
  ariaInvalid?: string | boolean
  ariaRequired?: string | boolean
}

const bindingKeys = new Set(['id', 'aria-describedby', 'aria-invalid', 'aria-required', 'ariaDescribedby', 'ariaInvalid', 'ariaRequired'])
const wrapperKeys = new Set(['class', 'style', 'role'])

const textAriaProps = {
  'aria-label': 'ariaLabel',
  'aria-labelledby': 'ariaLabelledby',
  'aria-details': 'ariaDetails',
  'aria-errormessage': 'ariaErrormessage',
  'aria-disabled': 'ariaDisabled',
  'aria-autocomplete': 'ariaAutocomplete',
  'aria-busy': 'ariaBusy',
  'aria-controls': 'ariaControls',
  'aria-current': 'ariaCurrent',
  'aria-expanded': 'ariaExpanded',
  'aria-haspopup': 'ariaHaspopup',
  'aria-live': 'ariaLive',
  'aria-atomic': 'ariaAtomic',
  'aria-relevant': 'ariaRelevant',
  'aria-owns': 'ariaOwns',
  'aria-roledescription': 'ariaRoledescription',
}

export function useFieldAttrs(props: FieldProps, textProps?: TextInputNativeAttributes) {
  const attrs = useAttrs()
  const id = useId()
  const helperId = `${id}-helper`
  const errorId = `${id}-error`

  function fieldProps() {
    return {
      label: props.label,
      helperMessage: props.helperMessage,
      error: props.error,
      disabled: props.disabled,
      required: props.required,
      ...Object.fromEntries(Object.entries(attrs).filter(([key]) => wrapperKeys.has(key) || bindingKeys.has(key))),
      ...(textProps && {
        id: textProps.id,
        'aria-describedby': Reflect.get(textProps, 'ariaDescribedby'),
        'aria-invalid': Reflect.get(textProps, 'ariaInvalid'),
        'aria-required': Reflect.get(textProps, 'ariaRequired'),
      }),
    }
  }

  function wrapperAttrs() {
    return Object.fromEntries(Object.entries(attrs).filter(([key]) => (
      (key !== 'class' && wrapperKeys.has(key)) || key === 'tabindex' || key.startsWith('data-')
      || (key.startsWith('aria-') && !bindingKeys.has(key))
    )))
  }

  function nativeAttrs() {
    const native = Object.fromEntries(Object.entries(attrs).filter(([key]) => !wrapperKeys.has(key) && !bindingKeys.has(key)))
    const maxLength = native.maxLength ?? native.maxlength
    if (typeof maxLength === 'string' || typeof maxLength === 'number') {
      delete native.maxlength
      native.maxLength = Number(maxLength)
    }
    if (textProps) {
      Object.assign(native, {
        inputmode: textProps.inputmode,
        minlength: textProps.minlength,
        pattern: textProps.pattern,
        title: textProps.title,
        tabindex: textProps.tabindex,
        ...Object.fromEntries(Object.entries(textAriaProps).map(([key, prop]) => [key, Reflect.get(textProps, prop)])),
      })
    }
    return native
  }

  function controlBindings(): BaseInputControlBindings {
    const ids = new Set(props.ariaDescribedby?.split(/\s+/).filter(Boolean))
    if (props.helperMessage) ids.add(helperId)
    if (props.error) ids.add(errorId)
    return {
      id: props.id || `${id}-control`,
      disabled: props.disabled ?? false,
      required: props.required ?? false,
      'aria-describedby': ids.size ? [...ids].join(' ') : undefined,
      'aria-invalid': props.error ? 'true' : props.ariaInvalid as AriaAttributes['aria-invalid'],
      'aria-required': props.required ? 'true' : props.ariaRequired as AriaAttributes['aria-required'],
    }
  }

  return { fieldProps, wrapperAttrs, nativeAttrs, controlBindings, helperId, errorId }
}
