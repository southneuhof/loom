import { defineAsyncComponent } from 'vue'
import { registerOutsideInteractionSelectors } from '../utilities/outside-interaction'

registerOutsideInteractionSelectors(['.map-search'])

export const LocationInput = defineAsyncComponent(() => import('../components/composites/form-inputs/LocationInput.vue'))
export const MultiLocationInput = defineAsyncComponent(() => import('../components/composites/form-inputs/MultiLocationInput.vue'))

export const locationRenderers = { location: LocationInput, 'multi-location': MultiLocationInput }

declare module '../renderers/formContracts' {
  interface FormRendererComponents {
    location: typeof import('../components/composites/form-inputs/LocationInput.vue').default
    'multi-location': typeof import('../components/composites/form-inputs/MultiLocationInput.vue').default
  }
}
