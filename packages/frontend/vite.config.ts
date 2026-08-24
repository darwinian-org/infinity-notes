import {defineConfig} from 'vitest/config'
import react from '@vitejs/plugin-react'
import {injectBuildIdentity} from './build-identity'

export default defineConfig({
  plugins: [react(), {name: 'infinity-notes-build-identity', transformIndexHtml: (html) => injectBuildIdentity(html)}],
  server: {
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
})
