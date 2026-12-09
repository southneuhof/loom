<script setup lang="ts" generic="TInput extends object, TKeys extends string">
import { computed, provide } from 'vue'
import type { FormInputSlotProps, FormSection } from '../../contracts/forms'
import { groupSections } from '../../contracts/sections'
import type { RuntimeFormField } from '../../forms/definitionTypes'
import { formArrayContextKey } from '../../forms/arrayField'
import type { useFormDraft } from '../../forms/useFormDraft'
import { useRendererRegistry } from '../../renderers/registry'
import BaseInput from '../inputs/BaseInput.vue'
import type { BaseInputControlBindings } from '../../contracts/formControlBindings'

const rendering = defineProps<{
  sections?: readonly FormSection<TKeys>[]
  context?: object
  session: Pick<ReturnType<typeof useFormDraft<TInput, object, unknown, TKeys, object, object>>,
    'arrayFields' | 'draft' | 'visibleKeys' | 'visibleFields' | 'issues' | 'validating' |
    'controlGeneration' | 'controlValue' | 'setValue' | 'issueFor' | 'touch' | 'setControlError' |
    'validatingField' | 'touchedField'>
}>()

const session = rendering.session
provide(formArrayContextKey, session.arrayFields)
const renderers = useRendererRegistry('form')

function fieldComponentKey(field: RuntimeFormField<TInput, TKeys>): string {
  return `${typeof field.renderer === 'string' ? field.renderer : field.key}:${session.controlGeneration(field.key)}`
}

function fieldSpan(field: RuntimeFormField<TInput, TKeys>): number {
  return Math.min(12, Math.max(1, field.span ?? 12))
}

function fieldValue<TKey extends TKeys>(key: TKey): FormInputSlotProps<TInput, TKey>['value'] {
  return session.controlValue(key) as FormInputSlotProps<TInput, TKey>['value']
}

function fieldId(field: RuntimeFormField<TInput, TKeys>): string {
  const configured = field.props.id
  return typeof configured === 'string' ? configured : session.arrayFields.id([field.key])
}

function fieldDisabled(field: RuntimeFormField<TInput, TKeys>): boolean {
  return session.arrayFields.disabled.value || typeof field.behavior?.derived === 'function' || field.props.disabled === true
}

function rendererProps(field: RuntimeFormField<TInput, TKeys>): Readonly<Record<string, unknown>> {
  const base = { ...field.props, label: field.label }
  if (field.renderer === 'table') return { ...base, field: field.key, context: field.props.context ?? rendering.context }
  if (field.renderer !== 'lookup') return base
  if (Object.hasOwn(field.props, 'context') || rendering.context === undefined) return base
  return { ...base, context: rendering.context }
}

function helperMessageFor(field: RuntimeFormField<TInput, TKeys>): string | undefined {
  const helperMessage: unknown = Reflect.get(field.props, 'helperMessage')
  return typeof helperMessage === 'string' ? helperMessage : undefined
}

function authoredAriaAttribute(field: RuntimeFormField<TInput, TKeys>, attribute: 'aria-describedby'): string | undefined
function authoredAriaAttribute(field: RuntimeFormField<TInput, TKeys>, attribute: 'aria-invalid'): BaseInputControlBindings['aria-invalid']
function authoredAriaAttribute(field: RuntimeFormField<TInput, TKeys>, attribute: 'aria-required'): BaseInputControlBindings['aria-required']
function authoredAriaAttribute(field: RuntimeFormField<TInput, TKeys>, attribute: 'aria-describedby' | 'aria-invalid' | 'aria-required'): unknown {
  return Reflect.get(field.props, attribute)
}

function inputSlotProps<TKey extends TKeys>(field: RuntimeFormField<TInput, TKey>, controlBindings: BaseInputControlBindings): FormInputSlotProps<TInput, TKey> {
  return {
    value: fieldValue(field.key),
    draft: session.draft.value,
    field: {
      key: field.key,
      renderer: field.renderer,
      label: field.label,
      required: field.required,
      props: { ...field.props },
      span: field.span,
    },
    setValue: (value) => session.setValue(field.key, value),
    setError: (message) => session.setControlError(field.key, message),
    error: session.issueFor(field.key),
    controlBindings,
    touched: session.touchedField(field.key),
    disabled: fieldDisabled(field),
    validating: session.validatingField(field.key),
    formValidating: session.validating.value,
  }
}

const formIssues = computed(() =>
  session.issues.value.filter((issue) => {
    const key = issue.path[0]
    return issue.path.length === 0 || typeof key !== 'string' || !session.visibleKeys.value.has(key)
  })
)

const fieldGroups = computed(() => groupSections(session.visibleFields.value, (field) => field.key, rendering.sections))
</script>

<template>
  <BaseInput v-if="formIssues.length > 0" class="rounded-lg bg-error-container px-4 py-3" :error="formIssues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')" />

  <component
    :is="group.title ? 'fieldset' : 'div'"
    v-for="(group, groupIndex) in fieldGroups"
    :key="group.key"
    :class="
      group.title
        ? ['is-form-section flex min-w-0 flex-col gap-4', groupIndex > 0 ? 'border-t border-outline-variant pt-5' : '']
        : groupIndex > 0
          ? 'border-t border-outline-variant pt-5'
          : 'contents'
    "
  >
    <legend v-if="group.title" class="w-full text-sm font-semibold leading-5 text-on-surface">{{ group.title }}</legend>
    <p v-if="group.title && group.description" class="-mt-2 text-sm leading-5 text-on-surface-variant">{{ group.description }}</p>

    <div class="grid grid-cols-12 gap-x-4 gap-y-5">
      <div v-for="field in group.entries" :key="field.key" class="is-form-field min-w-0" :style="{ gridColumn: `span ${fieldSpan(field)} / span ${fieldSpan(field)}` }">
        <BaseInput
          v-if="$slots[`input:${field.key}`]"
          :key="fieldComponentKey(field)"
          :id="fieldId(field)"
          :label="field.label"
          :helper-message="helperMessageFor(field)"
          :error="session.issueFor(field.key)"
          :required="field.required"
          :disabled="fieldDisabled(field)"
          :ariaInvalid="authoredAriaAttribute(field, 'aria-invalid')"
          :ariaRequired="authoredAriaAttribute(field, 'aria-required')"
          :ariaDescribedby="authoredAriaAttribute(field, 'aria-describedby')"
          v-slot="{ controlBindings }"
          @validation:touch="session.touch(field.key)"
        >
          <slot :name="`input:${field.key}`" v-bind="inputSlotProps(field, controlBindings)" />
        </BaseInput>

        <component
          v-else
          :is="typeof field.renderer === 'string' ? renderers.require(field.renderer) : field.renderer"
          :key="fieldComponentKey(field)"
          v-bind="rendererProps(field)"
          :model-value="session.controlValue(field.key)"
          @update:model-value="session.setValue(field.key, $event)"
          :id="fieldId(field)"
          :error="session.issueFor(field.key)"
          :required="field.required"
          :disabled="fieldDisabled(field)"
          @validation:touch="session.touch(field.key)"
          @validation:error="session.setControlError(field.key, $event)"
        />
      </div>
    </div>
  </component>
</template>
