import { defineConfig } from "tsup";

export default defineConfig({
  entry: {curation: "src/curation.ts", cli: "src/cli.ts", client: "src/client.ts"},
  format: ["esm"],
  dts: true,
  clean: true,
  target: "node20",
  sourcemap: true,
});
