import {existsSync, readFileSync, readdirSync} from "node:fs";
import {join, resolve} from "node:path";

const root = resolve(import.meta.dirname, "..");
const required = [
  "packages/review-workbench/package.json",
  "packages/review-workbench/src/server/api.ts",
  "packages/review-workbench/src/staging/privacy-policy.ts",
  "packages/review-workbench/src/staging/preview-worker.ts",
  "packages/review-workbench/wrangler.toml",
  "packages/bookops/src/reviews/gate-adapters.ts",
];
const problems = [];
for (const path of required) if (!existsSync(join(root, path))) problems.push(`missing required review workbench file: ${path}`);
const sourceRoot = join(root, "packages/review-workbench/src");
const sources = [];
const walk = (directory) => {
  for (const entry of readdirSync(directory, {withFileTypes: true})) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/\.(?:ts|tsx|css)$/u.test(entry.name) && !/\.test\./u.test(entry.name)) sources.push(path);
  }
};
if (existsSync(sourceRoot)) walk(sourceRoot);
for (const path of sources) {
  const text = readFileSync(path, "utf8");
  if (/https?:\/\/(?:www\.)?[a-z0-9.-]+\.[a-z]{2,}/iu.test(text)) problems.push(`external runtime URL in ${path.slice(root.length + 1)}`);
  if (/0\.0\.0\.0/u.test(text)) problems.push(`external bind surface in ${path.slice(root.length + 1)}`);
}
if (existsSync(join(root, "packages/review-workbench/wrangler.toml"))) {
  const wrangler = readFileSync(join(root, "packages/review-workbench/wrangler.toml"), "utf8");
  if (!/run_worker_first\s*=\s*true/u.test(wrangler)) problems.push("preview Worker must run before static assets so expiry cannot be bypassed");
}
if (problems.length) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`BookOps review workbench verified: ${sources.length} source files\n`);
}
