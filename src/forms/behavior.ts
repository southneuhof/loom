import { computed, watch } from 'vue'
import type { FormBehaviorContext, FormDraftSnapshot } from '../contracts/forms'
import { fieldKeys, fieldPatch, formFieldValue } from './fieldBinding'
import { equalValue, snapshotEditable } from './draftValues'
import type { RuntimeFormField } from './definitionTypes'

function invalidBehavior(key: string, member: string): never {
  throw new Error(`[loom][SURFACE_OPTION_INVALID] Form field "${key}" member "${member}" must be a function.`)
}

export function assertFormBehavior(value: unknown, key: string): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) invalidBehavior(key, 'behavior')
  const behavior = value as Record<string, unknown>
  for (const [member, callback] of Object.entries(behavior)) {
    if (member !== 'derived') invalidBehavior(key, `behavior.${member}`)
    if (typeof callback !== 'function') invalidBehavior(key, `behavior.${member}`)
  }
}

function callbackResult<TInput extends object, TKeys extends string>(
  field: RuntimeFormField<TInput, TKeys>,
  draft: object,
  context: object,
  read: (key: string) => void,
): unknown {
  const callback = field.behavior?.derived
  if (typeof callback !== 'function') return undefined
  const readonlyDraft = new Proxy(draft, {
    get(target, property, receiver) {
      if (typeof property === 'string') read(property)
      return snapshotEditable(Reflect.get(target, property, receiver))
    },
    set(_target, property) {
      throw new Error(`[loom][SURFACE_OPTION_INVALID] Form field "${field.key}" behavior.derived cannot write draft.${String(property)}.`)
    },
    deleteProperty(_target, property) {
      throw new Error(`[loom][SURFACE_OPTION_INVALID] Form field "${field.key}" behavior.derived cannot delete draft.${String(property)}.`)
    },
    defineProperty(_target, property) {
      throw new Error(`[loom][SURFACE_OPTION_INVALID] Form field "${field.key}" behavior.derived cannot define draft.${String(property)}.`)
    },
    getOwnPropertyDescriptor(target, property) {
      const descriptor = Reflect.getOwnPropertyDescriptor(target, property)
      if (!descriptor || !('value' in descriptor)) return descriptor
      return { ...descriptor, value: snapshotEditable(descriptor.value) }
    },
  })
  const behaviorContext: FormBehaviorContext<TInput, unknown> = {
    draft: readonlyDraft as FormDraftSnapshot<TInput>,
    value: formFieldValue(field.key, field, draft),
    context: context as Readonly<Record<string, unknown>>,
  }
  return callback(behaviorContext)
}

export function createDerivedRuntime<TInput extends object, TKeys extends string>(options: {
  fields: () => readonly RuntimeFormField<TInput, TKeys>[]
  draft: () => Readonly<Record<string, unknown>>
  context: () => object
  write: (patch: Record<string, unknown>) => void
}) {
  const plan = computed(() => {
    const fields = options.fields().filter((field) => field.behavior?.derived)
    if (!fields.length) return {}
    const writers = new Map(fields.flatMap((field) => fieldKeys(field.key, field).map((key) => [key, field] as const)))
    const draft = options.draft()
    const working = { ...draft }
    const patch: Record<string, unknown> = {}
    const context = options.context()

    for (let pass = 0; pass < 32; pass += 1) {
      const active = new Set<RuntimeFormField<TInput, TKeys>>()
      const settled = new Set<RuntimeFormField<TInput, TKeys>>()
      let changed = false
      function execute(field: RuntimeFormField<TInput, TKeys>): void {
        if (settled.has(field)) return
        if (active.has(field)) {
          const cycle = [...active].map(({ key }) => key)
          throw new Error(`[loom][SURFACE_OPTION_INVALID] Form behavior value-effect cycle: ${[...cycle.slice(cycle.indexOf(field.key)), field.key].join(' -> ')}.`)
        }
        active.add(field)
        const value = callbackResult(field, working, context, (key) => {
          const writer = writers.get(key)
          if (writer) execute(writer)
        })
        if (!equalValue(formFieldValue(field.key, field, working), value)) {
          const updates = fieldPatch(field.key, field, value)
          for (const [key, next] of Object.entries(updates)) {
            if (equalValue(working[key], next)) continue
            working[key] = next
            patch[key] = next
            changed = true
          }
        }
        active.delete(field)
        settled.add(field)
      }
      fields.forEach(execute)
      if (!changed) return Object.fromEntries(Object.entries(patch).filter(([key, value]) => !equalValue(draft[key], value)))
    }
    throw new Error('[loom][SURFACE_OPTION_INVALID] Form behavior did not converge after 32 passes.')
  })

  function settle(): void {
    for (let pass = 0; pass < 32; pass += 1) {
      const patch = plan.value
      if (!Object.keys(patch).length) return
      options.write(patch)
    }
    throw new Error('[loom][SURFACE_OPTION_INVALID] Form behavior field resolvers did not converge after 32 passes.')
  }

  return { settle, start: () => watch(plan, settle, { immediate: true }) }
}
