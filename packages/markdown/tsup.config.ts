// ABOUTME: Builds the analysis-only root and the presentation-oriented render subpath separately.
// ABOUTME: The split prevents Worker consumers from importing render-only dependencies.

import {defineConfig} from 'tsup'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    render: 'src/render.ts',
  },
  format: ['esm'],
  dts: true,
  clean: true,
})
