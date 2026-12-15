import { computed, toRef, toValue, watch, type ExtractPropTypes, type MaybeRef, type MaybeRefOrGetter, type PropType, type Ref } from 'vue'
import type { CollectionLoadContext, Load, OptionLoad, OptionLoadContext } from '../../contracts/load'
import type { QueryNamespace, QueryValues } from '../../query/contracts'
import type { CollectionResult } from '../../contracts/results'
import { useLoader } from '../../query/loader'
import { instanceIdentity } from '../core/useCoreData'
import { normalizeQueryFilters, resourceOptionsKey, stableToken } from '../../query/keys'
import { sourceScope, type Source } from '../../resources/source'
import { useCollectionQuery } from '../../query/collectionRequest'

type Option = Record<string, unknown>
type Options = readonly Option[] | CollectionResult<Option>
type SelectionContext = { static: boolean; pick: string; keys: readonly unknown[] }

export const optionProps = {
  data: Array as PropType<readonly Option[]>,
  load: Function as PropType<OptionLoad<Option>>,
  source: Object as PropType<Source<OptionLoadContext, Options, Record<string, never>>>,
  resource: String,
  namespace: String as PropType<QueryNamespace>,
  searchParameters: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
  pick: { type: String, default: 'id' },
  view: { type: String, default: 'name' },
}

function sameKeys(left: readonly unknown[], right: readonly unknown[]) {
  return left.length === right.length && left.every((key, index) => Object.is(key, right[index]))
}

export const optionParametersKey = (parameters?: Record<string, unknown>) => stableToken(normalizeQueryFilters(parameters ?? {}))

interface OptionRequestProps<TQuery extends QueryValues, TResult> {
  source?: Source<CollectionLoadContext<TQuery>, TResult, TQuery>
  load?: Load<CollectionLoadContext<TQuery>, TResult>
  namespace?: QueryNamespace
  searchParameters?: Record<string, unknown>
}

export function useOptionRequest<TQuery extends QueryValues, TResult>(
  props: OptionRequestProps<TQuery, TResult>,
  options: {
    resource: () => string
    operation?: () => string
    data?: MaybeRef<TResult | undefined>
    query?: MaybeRefOrGetter<QueryValues>
    enabled?: MaybeRefOrGetter<boolean>
  },
) {
  const parameters = computed(() => sourceScope(props.source, props.searchParameters))
  const request = useCollectionQuery<TQuery>(options.query ?? {}, () => props.source?.querySchema, options.enabled)
  const source = useLoader<CollectionLoadContext<TQuery>, TResult>({
    key: () => resourceOptionsKey({
      resource: props.source?.key ?? options.resource(),
      operation: props.source?.operation ?? options.operation?.(),
      namespace: props.source ? undefined : props.namespace,
      searchParameters: parameters.value,
      query: request.query.value,
    }),
    context: () => ({ query: request.query.value ?? {} as TQuery, searchParameters: parameters.value }),
    data: options.data,
    load: computed(() => {
      const read = props.source
      return read ? context => read.load(context) : props.load
    }),
    enabled: () => (toValue(options.enabled) ?? true) && request.query.value !== undefined,
  })
  return {
    ...source, parameters,
    error: computed(() => request.error.value ?? source.error.value),
    loading: computed(() => request.pending.value || source.loading.value),
  }
}

export function useOptionSource(
  props: ExtractPropTypes<typeof optionProps>,
  identify = (options: readonly Option[]) => options.map((item) => item[props.pick]),
) {
  const owner = instanceIdentity('option')
  const source = useOptionRequest<Record<string, never>, Options>(props, {
    resource: () => props.resource ?? owner,
    data: toRef(props, 'data'),
  })
  watch(() => props.load, (next, previous) => {
    if (!props.data && next && previous) void source.refresh().catch(() => undefined)
  })
  const staticKeys = computed(() => props.data && identify(props.data))
  const keys = computed(() => staticKeys.value ?? (props.source || props.load
    ? [props.source?.key ?? props.resource, props.source?.operation, props.source ? undefined : props.load, props.namespace, optionParametersKey(source.parameters.value)]
    : []))
  return {
    staticKeys,
    context: (...extra: unknown[]): SelectionContext => ({ static: !!props.data, pick: props.pick, keys: [...keys.value, ...extra] }),
    options: computed<readonly Option[]>(() => {
      const result = source.data.value ?? []
      return 'data' in result ? result.data : result
    }),
    error: source.error, loading: source.loading, refresh: source.refresh,
  }
}

export function hasOptionSelection(value: unknown): boolean {
  return Array.isArray(value) ? value.length > 0 : value != null && value !== ''
}

export function useOptionSelection<TModel, TContext extends SelectionContext>(
  model: Ref<TModel>,
  readContext: () => TContext,
  identify: (value: TModel, context: TContext) => readonly unknown[],
) {
  let previousContext = readContext()
  let previousIdentity = identify(model.value, previousContext)
  return {
    setModelValue(value: TModel) {
      const context = readContext()
      const identity = identify(value, context)
      if (!sameKeys(identify(model.value, context), identity)) {
        previousIdentity = identity
        model.value = value
      }
    },
    watchSelection(onChange: (event: { change: 'static' | 'stale' | 'model' | 'same'; initial: boolean; contextChanged: boolean; model: TModel }) => void) {
      let initial = true
      watch(() => ({ context: readContext(), value: model.value }), ({ context, value }) => {
        const modelChanged = !sameKeys(previousIdentity, identify(value, previousContext))
        const contextChanged = context.static !== previousContext.static || context.pick !== previousContext.pick
          || !sameKeys(previousContext.keys, context.keys)
        previousContext = context
        previousIdentity = identify(value, context)
        const change = (initial || contextChanged) && context.static ? 'static' : modelChanged ? 'model'
          : contextChanged && hasOptionSelection(value) ? 'stale' : 'same'
        onChange({ change, initial, contextChanged, model: value })
        initial = false
      }, { immediate: true, deep: true })
    },
  }
}
