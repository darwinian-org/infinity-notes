import {createHash} from "node:crypto";
import {copyFileSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function snapshot(bookRoot) {
  const rootPath = join(bookRoot, "image-manifest.json");
  const buildPath = join(bookRoot, "book-build", "image-manifest.json");
  const rootBytes = existsSync(rootPath) ? readFileSync(rootPath) : null;
  const buildBytes = existsSync(buildPath) ? readFileSync(buildPath) : null;
  const configPath = join(bookRoot, "book-build", "book-config.json");
  const configBytes = existsSync(configPath) ? readFileSync(configPath) : null;
  let configReference = null;
  if (configBytes) {
    const config = JSON.parse(configBytes.toString("utf8"));
    configReference = typeof config.image_manifest === "string" ? config.image_manifest : null;
  }
  return {
    root_present: rootBytes !== null, root_sha256: rootBytes ? sha256(rootBytes) : null,
    build_present: buildBytes !== null, build_sha256: buildBytes ? sha256(buildBytes) : null,
    config_present: configBytes !== null, config_sha256: configBytes ? sha256(configBytes) : null,
    config_reference: configReference,
  };
}

export function planImageManifestMigration(book, generatedAt) {
  const bookRoot = resolve(book);
  const state = snapshot(bookRoot);
  if (state.root_present && state.build_present && state.root_sha256 !== state.build_sha256) {
    throw new Error("split image manifests differ; reconcile editorial authority before migration");
  }
  const action = state.root_present && !state.build_present ? "move-root-to-build"
    : state.root_present && state.build_present ? "remove-identical-root"
      : !state.root_present && state.build_present ? "already-canonical" : "missing";
  const canonicalReference = join(bookRoot, "book-build", "image-manifest.json");
  const updateConfig = state.config_present && state.config_reference !== null &&
    resolve(state.config_reference) === join(bookRoot, "image-manifest.json");
  return {schema_version: 1, kind: "image-manifest/migration-plan", book_root: bookRoot,
    generated_at: generatedAt, action, before: state,
    config_update: updateConfig ? {from: state.config_reference, to: canonicalReference} : null,
    evidence_sha256: sha256(JSON.stringify({bookRoot, action, state, updateConfig, canonicalReference}))};
}

export function applyImageManifestMigration(book, plan) {
  const bookRoot = resolve(book);
  if (plan.book_root !== bookRoot) throw new Error("image manifest migration plan targets another book");
  const current = snapshot(bookRoot);
  if (JSON.stringify(current) !== JSON.stringify(plan.before)) throw new Error("image manifest migration plan drifted after review");
  const rootPath = join(bookRoot, "image-manifest.json");
  const buildPath = join(bookRoot, "book-build", "image-manifest.json");
  if (plan.action === "move-root-to-build") {
    copyFileSync(rootPath, buildPath);
    if (sha256(readFileSync(buildPath)) !== plan.before.root_sha256) throw new Error("image manifest migration copy verification failed");
    updateConfigReference(bookRoot, plan);
    rmSync(rootPath);
  } else if (plan.action === "remove-identical-root") {
    updateConfigReference(bookRoot, plan);
    rmSync(rootPath);
  } else if (plan.action === "missing") {
    throw new Error("no image manifest exists to migrate");
  }
  return {status: "applied", action: plan.action, after: snapshot(bookRoot)};
}

function updateConfigReference(bookRoot, plan) {
  if (!plan.config_update) return;
  const configPath = join(bookRoot, "book-build", "book-config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  if (config.image_manifest !== plan.config_update.from) throw new Error("image manifest config reference drifted after review");
  config.image_manifest = plan.config_update.to;
  const staged = `${configPath}.migrate-${process.pid}`;
  writeFileSync(staged, `${JSON.stringify(config, null, 2)}\n`, {flag: "wx", mode: 0o600});
  renameSync(staged, configPath);
}

function option(argv, name) {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
}

export function main(argv = process.argv.slice(2)) {
  if (argv.includes("--help")) {
    process.stdout.write("usage: migrate-image-manifest --book <dir> [--out <new-plan.json> | --plan <reviewed-plan.json> --apply]\n");
    return 0;
  }
  const book = option(argv, "--book");
  if (!book) throw new Error("image manifest migration requires --book");
  if (argv.includes("--apply")) {
    const planPath = option(argv, "--plan");
    if (!planPath) throw new Error("image manifest migration --apply requires --plan");
    const report = applyImageManifestMigration(book, JSON.parse(readFileSync(planPath, "utf8")));
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return 0;
  }
  const plan = planImageManifestMigration(book, new Date().toISOString());
  const output = option(argv, "--out");
  if (output) writeFileSync(output, `${JSON.stringify(plan, null, 2)}\n`, {flag: "wx", mode: 0o600});
  process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(); } catch (error) {
    process.stderr.write(`migrate-image-manifest: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
