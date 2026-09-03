import { defineConfig } from "tsup";

// Imports under scripts/ stay external: they are the single implementations
// the wave and the runner share, resolved from dist/ by the same relative
// path, and bundling them would duplicate what the wave runs.
const shared = {
  format: ["esm" as const],
  target: "node20",
  sourcemap: true,
  external: [/\/scripts\//],
};

export default defineConfig([
  {
    ...shared,
    entry: {curation: "src/curation.ts", contracts: "src/contracts.ts", client: "src/client.ts", runner: "src/runner.ts"},
    dts: true,
    clean: true,
  },
  {
    ...shared,
    entry: {cli: "src/cli.ts"},
    banner: {js: "#!/usr/bin/env node"},
    clean: false,
  },
]);
