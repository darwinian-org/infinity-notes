import {defineConfig} from "tsup";

export default defineConfig({
  entry: {"server-cli": "src/server/server-cli.ts"},
  format: ["esm"],
  platform: "node",
  target: "node20",
  outDir: "dist-server",
  clean: true,
  sourcemap: true,
  dts: false,
});
