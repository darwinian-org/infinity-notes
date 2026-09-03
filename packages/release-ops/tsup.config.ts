import { defineConfig } from "tsup";

export default defineConfig({
  entry: {curation: "src/curation.ts", contracts: "src/contracts.ts"},
  format: ["esm"],
  dts: true,
  clean: true,
  target: "node20",
  sourcemap: true,
});
