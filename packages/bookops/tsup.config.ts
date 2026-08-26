import { defineConfig } from "tsup";

export default defineConfig({
  entry: {index: "src/cli/index.ts", generate: "src/views/generate.ts"},
  format: ["esm"],
  dts: true,
  clean: true,
  target: "node20",
  sourcemap: true,
});
