import {execFileSync} from 'node:child_process'
import {defineConfig} from 'vitest/config'
import react from '@vitejs/plugin-react'
import {resolveBuildCommit} from './scripts/build-commit.mjs'

// The page carries the commit it was built from, so a release can prove the
// live frontend is the one its plan binds.
process.env.VITE_BUILD_COMMIT = resolveBuildCommit({
  env: process.env,
  gitHead: () => execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}),
})

export default defineConfig({
  plugins: [react()],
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
