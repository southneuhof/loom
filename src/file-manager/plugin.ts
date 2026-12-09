import { defineAsyncComponent, inject, type Plugin } from 'vue'
import { rendererRegistriesKey } from '../renderers/registry'
import type { FileManagerPluginOptions } from './contracts'
import { fileManagerKey } from './provider'

const fileManagerInput = defineAsyncComponent(() => import('../components/composites/form-inputs/FileManager/FileManagerInput.vue'))

declare module '../renderers/formContracts' {
  interface FormRendererComponents {
    'file-manager': typeof fileManagerInput
  }
}

function validate(options: FileManagerPluginOptions | undefined): asserts options is FileManagerPluginOptions {
  const prefix = '[loom/file-manager]'
  if (!options || typeof options !== 'object') throw new Error(`${prefix} options are required.`)
  if (typeof options.root !== 'string' || !options.root) throw new Error(`${prefix} root must be a non-empty string.`)
  if (typeof options.operations?.list !== 'function') throw new Error(`${prefix} operations.list is required.`)
  if (typeof options.values?.fromModel !== 'function' || typeof options.values?.toModel !== 'function') {
    throw new Error(`${prefix} values.fromModel and values.toModel are required.`)
  }
}

export const FileManagerPlugin: Plugin<[options: FileManagerPluginOptions]> = {
  install(app, options) {
    validate(options)
    const { registries, existing } = app.runWithContext(() => ({
      registries: inject(rendererRegistriesKey, null),
      existing: inject(fileManagerKey, null),
    }))
    if (!registries) {
      throw new Error('[loom/file-manager] Install FrameworkPlugin before FileManagerPlugin.')
    }
    if (existing) throw new Error('[loom/file-manager] Only one provider may be installed per app.')

    app.provide(fileManagerKey, options)
    registries.form.register('file-manager', fileManagerInput)
  },
}
