import { defineAsyncComponent, type Component } from 'vue'
import type { BuiltInFormRendererComponents } from './formContracts'
import FileInput from '../components/inputs/FileInput.vue'
import TextInput from '../components/inputs/TextInput.vue'

export const builtInFormRenderers = {
  text: TextInput,
  textarea: defineAsyncComponent(() => import('../components/inputs/TextareaInput.vue')),
  password: defineAsyncComponent(() => import('../components/inputs/PasswordInput.vue')),
  number: defineAsyncComponent(() => import('../components/inputs/NumberInput.vue')),
  select: defineAsyncComponent(() => import('../components/inputs/SelectInput.vue')),
  radio: defineAsyncComponent(() => import('../components/inputs/RadioGroupInput.vue')),
  date: defineAsyncComponent(() => import('../components/inputs/DateInput.vue')),
  daterange: defineAsyncComponent(() => import('../components/inputs/DateRangeInput.vue')),
  time: defineAsyncComponent(() => import('../components/inputs/TimeInput.vue')),
  checkbox: defineAsyncComponent(() => import('../components/inputs/CheckboxInput.vue')),
  'checkbox-group': defineAsyncComponent(() => import('../components/inputs/CheckboxGroupInput.vue')),
  switch: defineAsyncComponent(() => import('../components/inputs/SwitchInput.vue')),
  file: FileInput,
  image: defineAsyncComponent(() => import('../components/inputs/ImageInput.vue')),
  tag: defineAsyncComponent(() => import('../components/inputs/TagInput.vue')),
  lookup: defineAsyncComponent(() => import('../components/composites/form-inputs/LookupInput.vue')),
  table: defineAsyncComponent(() => import('../components/composites/form-inputs/TableInput.vue')) as Component,
  separator: defineAsyncComponent(() => import('../components/composites/form-inputs/FormSeparator.vue')),
} satisfies BuiltInFormRendererComponents
