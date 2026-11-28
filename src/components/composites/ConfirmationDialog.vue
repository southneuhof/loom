<script setup lang="ts">
import { computed, getCurrentInstance, ref, type PropType } from 'vue'
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, IconButton, SplitButton } from '@southneuhof/loom-m3'
import { useFrameworkUiDefaults } from '../views/uiDefaults'

type ButtonKind = 'button' | 'icon' | 'split'
type ButtonVariant = 'elevated' | 'filled' | 'tonal' | 'outlined' | 'text' | 'standard'
type ButtonColor = 'primary' | 'warning' | 'error' | 'info' | 'success'
type ButtonSize = 'square' | 'full'
type ButtonType = 'button' | 'submit' | 'reset'

export type ConfirmationDialogActions = {
  label: string
  appearance?: {
    variant?: ButtonVariant
    kind?: ButtonKind
    color?: ButtonColor
    size?: ButtonSize
    type?: ButtonType
    disabled?: boolean
  }
  onClick: (setOpen: (open: boolean) => void) => unknown | Promise<unknown>
  onSuccess?: () => void
  onError?: (error: unknown) => void
}

const props = defineProps({
  title: {
    type: String,
    default: undefined,
  },
  message: {
    type: String,
    default: undefined,
  },
  actions: {
    type: Array as PropType<ConfirmationDialogActions[]>,
    default: null,
  },
  onConfirm: {
    type: Function as PropType<(setOpen: (open: boolean) => void) => unknown | Promise<unknown>>,
    default: null,
  },
  onCancel: {
    type: Function as PropType<() => unknown | Promise<unknown>>,
    default: null,
  },
  onSuccess: {
    type: Function as PropType<() => void>,
    default: null,
  },
  onError: {
    type: Function as PropType<(error: unknown) => void>,
    default: null,
  },
  data: {
    type: Object,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
})

const open = ref(false)
const isPending = ref(false)

function setOpen(value: boolean) {
  open.value = value
}

function actionClasses(appearance: ConfirmationDialogActions['appearance']) {
  switch (appearance?.color) {
    case 'info':
      return appearance.variant === 'tonal' ? 'bg-info-container text-on-info-container' : appearance.variant === 'filled' || !appearance.variant ? 'bg-info text-on-info' : 'text-info'
    case 'success':
      return appearance.variant === 'tonal' ? 'bg-success-container text-on-success-container' : appearance.variant === 'filled' || !appearance.variant ? 'bg-success text-on-success' : 'text-success'
    case 'warning':
      return appearance.variant === 'tonal' ? 'bg-warning-container text-on-warning-container' : appearance.variant === 'filled' || !appearance.variant ? 'bg-warning text-on-warning' : 'text-warning'
  }
}
const instance = getCurrentInstance()
const uiDefaults = useFrameworkUiDefaults()
const resolvedTitle = computed(() => props.title ?? uiDefaults.confirmTitle)
const resolvedMessage = computed(() => props.message ?? uiDefaults.confirmMessage)

const resolvedActions = computed<ConfirmationDialogActions[]>(() => {
  const isActionsPropDeclared = !!instance?.vnode.props && 'actions' in instance.vnode.props
  if (isActionsPropDeclared) return props.actions ?? []

  return [
    {
      label: 'Continue',
      appearance: {
        color: 'primary',
        variant: 'text',
      },
      onClick: (setOpen) => (props.onConfirm ? props.onConfirm(setOpen) : setOpen(false)),
      onSuccess: props.onSuccess ?? undefined,
      onError: props.onError ?? undefined,
    },
    {
      label: 'Cancel',
      appearance: {
        color: 'error',
        variant: 'filled',
      },
      onClick: (setOpen) => {
        if (props.onCancel) return props.onCancel()
        setOpen(false)
      },
    },
  ]
})

function isPromiseLike(value: unknown): value is Promise<unknown> {
  return !!value && typeof (value as Promise<unknown>).then === 'function'
}

async function handleAction(action: ConfirmationDialogActions, setOpen: (open: boolean) => void) {
  if (isPending.value) return

  try {
    const result = action.onClick(setOpen)

    if (isPromiseLike(result)) {
      isPending.value = true
      try {
        await result
        action.onSuccess?.()
        setOpen(false)
      } catch (error) {
        action.onError?.(error)
      } finally {
        isPending.value = false
      }
      return
    }

    setOpen(false)
  } catch (error) {
    console.error(error)
  }
}
</script>

<template>
  <slot v-if="disabled" name="trigger" :disabled="disabled" :set-open="setOpen" />
  <Dialog v-else v-model:open="open">
    <DialogTrigger v-if="$slots.trigger" as-child>
      <slot name="trigger" :disabled="disabled" :set-open="setOpen" />
    </DialogTrigger>
    <DialogContent show-close :class="[$attrs.class, { 'pointer-events-none': isPending }]">
      <template v-if="$slots.icon" #icon><slot name="icon" /></template>
      <DialogHeader class="pe-12">
        <DialogTitle><slot name="title">{{ resolvedTitle }}</slot></DialogTitle>
        <DialogDescription><slot name="description">{{ resolvedMessage }}</slot></DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <template v-for="(action, idx) in resolvedActions" :key="idx">
          <IconButton
            v-if="action.appearance?.kind === 'icon'"
            :variant="action.appearance.variant === 'text' ? 'standard' : action.appearance.variant === 'elevated' ? 'filled' : action.appearance.variant ?? 'filled'"
            :tone="action.appearance.color === 'error' ? 'error' : 'default'"
            :type="action.appearance.type"
            :disabled="isPending || action.appearance.disabled"
            :class="!isPending && !action.appearance.disabled && actionClasses(action.appearance)"
            :ariaLabel="action.label"
            @click="handleAction(action, setOpen)"
          >{{ action.label }}</IconButton>
          <SplitButton
            v-else-if="action.appearance?.kind === 'split'"
            :variant="action.appearance.variant === 'text' || action.appearance.variant === 'standard' ? 'filled' : action.appearance.variant"
            :tone="action.appearance.color === 'error' ? 'error' : 'default'"
            :disabled="isPending || action.appearance.disabled"
            :menu-enabled="false"
          >
            <template #primary="{ class: segmentClass }">
              <Button
                :type="action.appearance.type"
                :class="[segmentClass, !isPending && !action.appearance.disabled && actionClasses(action.appearance)]"
                :disabled="isPending || action.appearance.disabled"
                @click="handleAction(action, setOpen)"
              >{{ action.label }}</Button>
            </template>
          </SplitButton>
          <Button
            v-else
            :variant="action.appearance?.variant === 'standard' ? 'text' : action.appearance?.variant"
            :tone="action.appearance?.color === 'error' ? 'error' : 'default'"
            :type="action.appearance?.type"
            :disabled="isPending || action.appearance?.disabled"
            :class="!isPending && !action.appearance?.disabled && actionClasses(action.appearance)"
            @click="handleAction(action, setOpen)"
          >{{ action.label }}</Button>
        </template>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
