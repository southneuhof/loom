import type { Component, FunctionalComponent } from 'vue'
import type { builtInFormRenderers } from './form'
import type { TableInputProps } from '../components/composites/form-inputs/tableInput.types'
import type { LookupInputProps } from '../components/composites/form-inputs/lookupInput.types'
import type { TextInputDataAttributes } from '../components/inputs/textInput.types'
import type { DrawingCanvasProps, FileInputMode, FileInputModelValue, FileInputProps, ImageInputProps } from '../components/inputs/fileInput.types'

type PublicFormProps<T> = T extends abstract new (...args: infer _TArgs) => infer TInstance
  ? TInstance extends { $props: infer TProps }
    ? TProps
    : never
  : T extends FunctionalComponent<infer TProps>
    ? TProps
    : never

type BuiltInFormRendererComponents = typeof builtInFormRenderers

export interface FormRendererComponents extends BuiltInFormRendererComponents {}

export type FormRendererKey = keyof FormRendererComponents & string

export type FormRenderer = FormRendererKey | Component

type FormOwnedProp =
  | 'required'
  | 'label'
  | 'modelValue'
  | 'model-value'
  | 'onUpdate:modelValue'
  | 'onUpdate:model-value'
  | 'value'
  | 'setValue'
  | 'draft'
  | 'field'
  | 'error'
  | 'touched'
  | 'validating'
  | 'formValidating'
  | 'onValidation:touch'
  | 'onValidation:error'
  | 'validation:touch'
  | 'validation:error'

export type FormRendererPropBag<TRenderer extends FormRenderer, TContext extends object = Readonly<Record<string, unknown>>> = TRenderer extends 'table'
  ? TableInputProps<object, object, TContext>
  : TRenderer extends 'lookup'
    ? LookupInputProps<object, TContext>
    : TRenderer extends 'file'
      ? FileInputProps<FileInputMode, boolean>
      : TRenderer extends 'image'
        ? ImageInputProps<FileInputMode, boolean>
        : TRenderer extends 'canvas'
          ? DrawingCanvasProps<FileInputMode>
          : TRenderer extends FormRendererKey
            ? PublicFormProps<FormRendererComponents[TRenderer]>
            : PublicFormProps<TRenderer>

type WithoutFormOwnedProps<TProps> = TProps extends object ? Omit<TProps, FormOwnedProp> : never

export type FormRendererProps<TRenderer extends FormRenderer, TContext extends object = Readonly<Record<string, unknown>>> = (TRenderer extends 'table'
  ? WithoutFormOwnedProps<FormRendererPropBag<TRenderer, TContext>>
  : Omit<FormRendererPropBag<TRenderer, TContext>, FormOwnedProp>) &
  (TRenderer extends 'text' | 'password' ? TextInputDataAttributes : {})

type RequiredKeys<TObject> = TObject extends object
  ? {
      [TKey in keyof TObject]-?: {} extends Pick<TObject, TKey> ? never : TKey
    }[keyof TObject]
  : never

export type FormRendererNeedsProps<TRenderer extends FormRenderer, TContext extends object = Readonly<Record<string, unknown>>> = [RequiredKeys<FormRendererProps<TRenderer, TContext>>] extends [never]
  ? false
  : true

export type FormComponentModelInput<TComponent> = PublicFormProps<TComponent> extends infer TProps ? (TProps extends { modelValue?: unknown } ? TProps['modelValue'] : never) : never

type ModelUpdateValue<TComponent> =
  PublicFormProps<TComponent> extends infer TProps
    ? TProps extends { 'onUpdate:modelValue'?: (...args: infer TArgs) => unknown }
      ? TArgs extends [infer TValue, ...unknown[]]
        ? TValue
        : never
      : never
    : never

type MatchingModelValue<TComponent> = [Exclude<FormComponentModelInput<TComponent>, undefined>] extends [Exclude<ModelUpdateValue<TComponent>, undefined>]
  ? [Exclude<ModelUpdateValue<TComponent>, undefined>] extends [Exclude<FormComponentModelInput<TComponent>, undefined>]
    ? Exclude<FormComponentModelInput<TComponent>, undefined>
    : never
  : never

export type FormRendererModelValue<TRenderer extends FormRenderer> = TRenderer extends 'table'
  ? Exclude<TableInputProps<object, object>['modelValue'], undefined>
  : TRenderer extends 'file' | 'image'
    ? FileInputModelValue<FileInputMode, boolean>
    : TRenderer extends 'canvas'
      ? FileInputModelValue<FileInputMode, false>
      : TRenderer extends FormRendererKey
        ? MatchingModelValue<FormRendererComponents[TRenderer]>
        : ModelUpdateValue<TRenderer>
