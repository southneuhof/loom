<script
  setup
  lang="ts"
  generic="
    TInput extends object,
    TOutput extends object,
    TResult,
    TKeys extends string = Extract<keyof TInput, string>,
    TContext extends object = Readonly<Record<string, unknown>>,
    TFields extends object = {}
  "
>
import { computed, getCurrentInstance, onBeforeUpdate, ref, useAttrs } from 'vue'
import type { FormDraftSnapshot, FormSlots, FormSubmission } from '../../contracts/forms'
import { WriteRefreshError, type SubmitError } from '../../contracts/results'
import { formNativeAttributeNames, type FormProps } from '../../forms/props'
import { useFormSession } from '../../forms/useFormSession'
import { useFrameworkUiDefaults } from '../../defaults/uiDefaults'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@southneuhof/loom-m3-vue'
import LoadingState from '../base/LoadingState.vue'
import FormRendering from './FormRendering.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps<FormProps<TInput, TOutput, TResult, TKeys, TContext, TFields>>()
defineSlots<FormSlots<TInput, TKeys, TOutput, TResult, TContext>>()
const emit = defineEmits<{
  (event: 'update:modelValue', value: FormDraftSnapshot<TInput>): void
  (event: 'submitted', submission: FormSubmission<TOutput, TResult>): void
  (event: 'error', error: SubmitError): void
  (event: 'reset'): void
}>()

const attrs = useAttrs()
for (const member of ['run', 'form']) {
  if (Object.hasOwn(attrs, member)) {
    throw new Error(`[loom][SURFACE_OPTION_INVALID] Form member "${member}" was removed; expected a flat Form prop bag.`)
  }
}
const bindings = getCurrentInstance()?.vnode.props ?? {}
const controlled = Object.hasOwn(bindings, 'modelValue') || Object.hasOwn(bindings, 'model-value')
const session = useFormSession<TInput, TOutput, TResult, TKeys, TContext, TFields>(props, {
  updateModel: (value) => emit('update:modelValue', value),
  submitted: (submission) => emit('submitted', submission),
  error: (error) => emit('error', error),
  reset: () => emit('reset'),
}, controlled)
const { confirmation, submitting, submitPending, postWriteError, inputPending, loading, loadError, submit, reset, refresh, validate } = session
const { dirty, validating, draft } = session.draft
const { submitLabel: defaultSubmitLabel } = useFrameworkUiDefaults()
const submitLabel = computed(() => props.submitLabel ?? defaultSubmitLabel)
const attrsRevision = ref(0)

const nativeFormBindings = computed<Record<string, unknown>>(() => {
  attrsRevision.value
  const declared: Record<string, unknown> = {}
  for (const name of [...formNativeAttributeNames, ...Object.keys(props).filter((name) => name.startsWith('aria'))]) {
    const prop = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
    const attribute = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
    const value = Reflect.get(props, prop)
    if (value !== undefined) declared[attribute] = value
  }
  for (const [name, value] of Object.entries(attrs)) {
    if (name === 'class' || name === 'style' || name.startsWith('data-') || name.startsWith('onSubmit')) declared[name] = value
  }
  return declared
})

onBeforeUpdate(() => {
  attrsRevision.value += 1
})

defineExpose({ draft, dirty, submitting, submitPending, postWriteError, validating, inputPending, validate, submit, reset, refresh })
</script>

<template>
  <form v-bind="nativeFormBindings" :id="session.draft.formId" :novalidate="props.novalidate === '' ? true : (props.novalidate ?? true)" class="flex flex-col gap-5" @submit.prevent="submit()">
    <div v-if="postWriteError" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-error-container px-4 py-3 text-sm leading-5 text-on-error-container">
      <p v-if="postWriteError instanceof WriteRefreshError">Changes saved. The data could not be refreshed.</p>
      <p v-else>The save may have completed. Check the record before starting another save.</p>
      <Button v-if="postWriteError instanceof WriteRefreshError" type="button" variant="text" class="min-w-0 px-4" @click="session.refresh">Retry refresh</Button>
    </div>

    <slot v-if="loading" name="loading">
      <LoadingState class="rounded-lg bg-surface-container px-4 py-3" />
    </slot>

    <template v-else-if="loadError">
      <slot name="load-error" :error="loadError" :refresh="session.refresh">
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-error-container px-4 py-3 text-on-error-container">
          <p role="alert" class="text-sm leading-5">{{ loadError.message }}</p>
          <Button type="button" variant="text" class="min-w-0 px-4" @click="session.refresh">Retry</Button>
        </div>
      </slot>
    </template>

    <template v-else>
      <FormRendering :session="session.draft" :sections="props.sections" :context="props.context">
        <template v-for="name in Object.keys($slots).filter((name) => name.startsWith('input:'))" #[name]="bindings">
          <slot :name="name" v-bind="bindings" />
        </template>
      </FormRendering>

      <slot
        name="actions"
        :submit="submit"
        :reset="reset"
        :refresh="session.refresh"
        :submitting="submitting"
        :submit-pending="submitPending"
        :post-write-error="postWriteError"
        :validating="validating"
        :dirty="dirty"
        :input-pending="inputPending"
      >
        <div v-if="typeof props.submit === 'function'" class="flex justify-end">
          <Button type="submit" :disabled="props.disabled === true || loading || submitPending || submitting || inputPending || postWriteError !== undefined" @mousedown.left.prevent>
            {{ submitting ? (props.submittingLabel ?? submitLabel) : submitLabel }}
          </Button>
        </div>
      </slot>
    </template>
  </form>
  <Dialog :open="!!confirmation" @update:open="open => { if (!open) session.settleConfirmation(false) }">
    <DialogContent show-close class="min-w-0 max-h-[95vh]">
      <DialogHeader>
        <DialogTitle>{{ confirmation?.title }}</DialogTitle>
        <DialogDescription>{{ confirmation?.message }}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button type="button" variant="text" @click="session.settleConfirmation(false)">Cancel</Button>
        <Button type="button" @click="session.settleConfirmation(true)">Continue</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
