import type { App, Plugin } from 'vue'
import type { QueryClient } from '@tanstack/vue-query'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { frameworkAdaptersKey, type FrameworkAdaptersInput } from './projectAdapters'
import { frameworkQueryClientKey } from '../query/client'
import { pageReadinessKey, type createPageReadiness } from '../query/readiness'
import { installReadFailureFeedback } from '../query/feedback'
import { builtInFormRenderers } from '../renderers/form'
import { createRendererRegistries, rendererRegistriesKey, type RendererRegistriesInput } from '../renderers/registry'
import { createResourceRuntime, resourceRuntimeKey, type ResourceRuntime } from './resourceRuntime'
import {
  frameworkUiDefaultsKey,
  resolveFrameworkUiDefaults,
  type FrameworkUiDefaultsInput,
} from '../defaults/uiDefaults'

export type FrameworkPluginOptions = (
  | { runtime: ResourceRuntime; adapters?: never; queryClient?: never }
  | { runtime?: never; adapters?: FrameworkAdaptersInput; queryClient?: QueryClient }
) & {
  readiness?: ReturnType<typeof createPageReadiness>
  /** Project renderer implementations, registered per surface. */
  renderers?: RendererRegistriesInput
  /** App-level chrome defaults for view shells. */
  uiDefaults?: FrameworkUiDefaultsInput
}

export const FrameworkPlugin: Plugin<[options?: FrameworkPluginOptions]> = {
  install(app: App, options: FrameworkPluginOptions = {}) {
    const runtime = options.runtime ?? createResourceRuntime(options)
    const { adapters, queryClient } = runtime
    app.provide(resourceRuntimeKey, runtime)
    app.provide(frameworkAdaptersKey, adapters)
    if (options.readiness) app.provide(pageReadinessKey, options.readiness)

    app.provide(rendererRegistriesKey, createRendererRegistries({
      form: { ...builtInFormRenderers, ...options.renderers?.form },
      display: options.renderers?.display,
    }))
    app.provide(frameworkUiDefaultsKey, resolveFrameworkUiDefaults(options.uiDefaults))

    app.provide(frameworkQueryClientKey, queryClient)
    app.use(VueQueryPlugin, { queryClient })
    installReadFailureFeedback(app, queryClient)
  },
}
