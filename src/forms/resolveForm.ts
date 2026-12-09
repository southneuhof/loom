import { computed, markRaw, toRaw } from 'vue'
import type { FormDefinition, FormFieldContext, FormInput } from '../contracts/forms'
import { resolveLabel } from '../contracts/labels'
import { useRendererRegistry } from '../renderers/registry'
import { associateResourceLoader, resourceLoaderIdentity } from '../resources/sourceMetadata'
import { stableValue } from '../query/keys'
import { createSchemaRuntime } from '../schemas/schemaRuntime'
import type { RuntimeFormField } from './definitionTypes'
import type { FormOutputs, FormPublisher } from './outputs'
import { assertFormDefinition, assertFormFields } from './assertFormDefinition'
import { fieldKeys, fieldPatch } from './fieldBinding'
import { snapshotDraft } from './draftValues'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function formDefaults<TInput extends object, TKeys extends string>(fields: readonly RuntimeFormField<TInput, TKeys>[], overrides: readonly (object | undefined)[] = []): Record<string, unknown> {
  const values: Record<string, unknown> = {}
  for (const field of fields) {
    if (Object.hasOwn(field, 'initialValue') && !overrides.some((value) => value !== undefined && fieldKeys(field.key, field).some((key) => Object.hasOwn(value, key)))) {
      Object.assign(values, fieldPatch(field.key, field, typeof field.initialValue === 'function' ? field.initialValue() : field.initialValue))
    }
  }
  return values
}

export function resolveForm<TInput extends object, TOutput extends object, TResult, TKeys extends string, TContext extends object, TFields extends object>(options: {
  definition: () => FormDefinition<TInput, TOutput, TResult, TKeys, TContext, TFields>
  context: () => TContext
  outputs: FormOutputs
}) {
  const renderers = useRendererRegistry('form')
  const definition = computed(options.definition)
  const schema = computed(() => definition.value.schema)
  const runtime = computed(() => {
    if (!schema.value) throw new Error('[loom][FORM_SCHEMA_REQUIRED] Form requires a raw schema.')
    return createSchemaRuntime(schema.value)
  })
  const configuration = computed(() => {
    assertFormDefinition<TInput, TOutput, TResult, TKeys, TContext, TFields>(definition.value, runtime.value)
    const entries = Object.entries(definition.value.fields)
    const dynamicKeys = new Set(entries.filter(([, entry]) => typeof entry === 'function').map(([key]) => key))
    return { definition: definition.value, entries, dynamicKeys }
  })

  function normalize(key: string, input: FormInput<TInput>): RuntimeFormField<TInput, TKeys> {
    if (typeof input.renderer === 'string' && !renderers.has(input.renderer)) {
      throw new Error(`[loom][RENDERER_NOT_REGISTERED] Form field "${key}" uses unregistered form renderer "${input.renderer}".`)
    }
    return {
      ...input,
      renderer: typeof input.renderer === 'string' ? input.renderer : markRaw(toRaw(input.renderer)),
      key: key as TKeys,
      label: resolveLabel(key, input.label, configuration.value.definition.labels),
      props: { ...input.props },
      visible: input.visible !== false,
      required: input.required ?? fieldKeys(key, input).some((name) => runtime.value.requiredKeys.has(name)),
    }
  }

  const staticFields = computed(() => new Map(configuration.value.entries.flatMap(([key, entry]) =>
    typeof entry === 'function' ? [] : [[key, normalize(key, entry)] as const],
  )))

  type ResolverLoaderState = { signature: string | undefined; current: Function; forwarder: (...args: unknown[]) => unknown }
  const resolverLoaders = new Map<string, ResolverLoaderState>()
  const resolverLoaderRoles = ['load', 'loadDetail'] as const
  const resolveFieldLoaders = (key: string, input: unknown): unknown => {
    if (!isRecord(input) || !isRecord(input.props)) return input
    const props = { ...input.props }
    let changed = false
    for (const role of resolverLoaderRoles) {
      const load = Reflect.get(props, role)
      if (typeof load !== 'function') continue
      const identity = resourceLoaderIdentity(load)
      const signature = identity === undefined ? undefined : JSON.stringify(stableValue(identity))
      const loaderKey = JSON.stringify([key, role])
      let state = resolverLoaders.get(loaderKey)
      if (!state || state.signature !== signature) {
        const nextState: ResolverLoaderState = {
          signature,
          current: load,
          forwarder: (...args) => Reflect.apply(nextState.current, undefined, args),
        }
        if (identity !== undefined) associateResourceLoader(nextState.forwarder, identity)
        resolverLoaders.set(loaderKey, nextState)
        state = nextState
      } else state.current = load
      if (load !== state.forwarder) {
        props[role] = state.forwarder
        changed = true
      }
    }
    return changed ? { ...input, props } : input
  }
  function fieldsFor(sourceDraft: object, publish: FormPublisher, retainLoaders: boolean): readonly RuntimeFormField<TInput, TKeys>[] {
    const { entries, dynamicKeys } = configuration.value
    if (!dynamicKeys.size) return [...staticFields.value.values()]

    const context: FormFieldContext<TInput, TContext> = {
      draft: snapshotDraft<TInput>(sourceDraft),
      outputs: options.outputs,
      publish,
      context: options.context(),
    }
    const inputs = entries.map(([key, entry]) => {
      if (typeof entry !== 'function') return [key, entry] as const
      const input = (entry as (context: FormFieldContext<TInput, TContext>) => unknown)(context)
      return [key, retainLoaders ? resolveFieldLoaders(key, input) : input] as const
    })
    assertFormFields(Object.fromEntries(inputs), runtime.value.inputKeys, dynamicKeys)
    return inputs.map(([key, input]) => staticFields.value.get(key) ?? normalize(key, input as FormInput<TInput>))
  }

  return { configuration, runtime, fieldsFor }
}
