import {createHash} from "node:crypto";
import {copyFileSync, existsSync, readFileSync, rmSync} from "node:fs";
import {join, resolve} from "node:path";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function snapshot(bookRoot) {
  const rootPath = join(bookRoot, "image-manifest.json");
  const buildPath = join(bookRoot, "book-build", "image-manifest.json");
  const rootBytes = existsSync(rootPath) ? readFileSync(rootPath) : null;
  const buildBytes = existsSync(buildPath) ? readFileSync(buildPath) : null;
  return {
    root_present: rootBytes !== null, root_sha256: rootBytes ? sha256(rootBytes) : null,
    build_present: buildBytes !== null, build_sha256: buildBytes ? sha256(buildBytes) : null,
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
  return {schema_version: 1, kind: "image-manifest/migration-plan", book_root: bookRoot,
    generated_at: generatedAt, action, before: state,
    evidence_sha256: sha256(JSON.stringify({bookRoot, action, state}))};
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
    rmSync(rootPath);
  } else if (plan.action === "remove-identical-root") {
    rmSync(rootPath);
  } else if (plan.action === "missing") {
    throw new Error("no image manifest exists to migrate");
  }
  return {status: "applied", action: plan.action, after: snapshot(bookRoot)};
}
