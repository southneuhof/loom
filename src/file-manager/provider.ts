import { inject, type InjectionKey } from 'vue'
import type { FileManagerPluginOptions } from './contracts'

export const fileManagerKey: InjectionKey<FileManagerPluginOptions> = Symbol.for('loom-file-manager')

export function useOptionalFileManager(): FileManagerPluginOptions | undefined {
  return inject(fileManagerKey, undefined)
}

export function useFileManager(): FileManagerPluginOptions {
  const provider = useOptionalFileManager()
  if (!provider) throw new Error('[loom/file-manager] FileManagerPlugin is not installed.')
  return provider
}
