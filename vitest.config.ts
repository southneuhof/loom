import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  test: {
    css: false,
    environment: 'jsdom',
    experimental: { fsModuleCache: true },
    isolate: false,
    fileParallelism: false,
    pool: 'threads',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.spec.ts'],
    exclude: ['src/**/*.browser.spec.ts'],
  },
})
