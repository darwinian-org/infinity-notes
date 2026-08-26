import { defineConfig } from "tsup";

export default defineConfig({
  entry: {curation: "src/curation.ts", cli: "src/cli.ts", client: "src/client.ts",
    "live-verification": "src/live-verification.ts", "deployment-identity": "src/deployment-identity.ts",
    "production-verify": "src/production-verify.ts"},
  format: ["esm"],
  dts: true,
  clean: true,
  target: "node20",
  sourcemap: true,
});
