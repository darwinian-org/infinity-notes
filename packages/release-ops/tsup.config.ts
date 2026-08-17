import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/curation.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  target: "node20",
  sourcemap: true,
});
