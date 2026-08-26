import {releaseHttpClient} from "./http-client.ts";
import {createHash} from "node:crypto";
import {readFileSync, writeFileSync} from "node:fs";
import {resolveOperatorPath, operatorWorkingDirectory} from "./operator-paths.ts";
import {reconcileLiveCatalog, validateCuration, type LiveCatalogDecision} from "./curation.ts";
import {planSha256For, type InventoryEntry} from "./artifact-builder.ts";
import {materializeWorkspaceReleaseInput} from "./workspace-builder.ts";

const COMMANDS = ["plan", "begin", "apply", "verify-target", "activate", "verify-pages", "verify-live", "close", "rollback", "abort-before-apply", "status", "curation"];

function usage(): string {
  return `usage: release-ops <${COMMANDS.join("|")}> [options]\n\nPlan is read-only. Every remote mutation is a separate reviewed command.`;
}

function option(argv: string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
}

interface ReviewedPlanInput {
  schema_version: 1;
  release_id: string;
  release_type: "addition" | "replacement";
  book_id: string;
  target_prefix: string;
  manifest_sha256: string;
  entries: Array<{key: string; bytes: number; sha256: string}>;
}

export function buildRemoteAwarePlan(input: ReviewedPlanInput, observation: {
  pointer: {schema_version: 1; base_prefix: string; layers: unknown[]};
  pointerEtag: string;
  liveCatalogIds: string[];
  targetInventoryCount: number;
  recordedAt: string;
}) {
  const sha = /^[a-f0-9]{64}$/u;
  if (input.schema_version !== 1 || !/^[a-z0-9][a-z0-9-]{0,127}$/u.test(input.release_id) ||
    !/^[a-z0-9][a-z0-9-]{0,127}$/u.test(input.book_id) || !sha.test(input.manifest_sha256) ||
    !input.target_prefix.endsWith(`/${input.release_id}/books`) || !Array.isArray(input.entries) || input.entries.length === 0) {
    throw new Error("reviewed release input is invalid");
  }
  if (observation.targetInventoryCount !== 0) throw new Error("immutable release target is not empty");
  const alreadyLive = observation.liveCatalogIds.includes(input.book_id);
  if ((input.release_type === "addition" && alreadyLive) || (input.release_type === "replacement" && !alreadyLive)) {
    throw new Error(`release type ${input.release_type} disagrees with the live catalog`);
  }
  const entries = input.entries.map((entry) => {
    if (typeof entry.key !== "string" || !entry.key.startsWith(`${input.target_prefix}/`) ||
      !Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || !sha.test(entry.sha256)) {
      throw new Error("reviewed release inventory contains an invalid entry");
    }
    return {...entry, content: ""} as InventoryEntry;
  });
  if (new Set(entries.map((entry) => entry.key)).size !== entries.length) throw new Error("reviewed release inventory contains duplicate keys");
  const planSha256 = planSha256For(entries);
  const pointerBeforeSha256 = createHash("sha256").update(JSON.stringify(observation.pointer)).digest("hex");
  const plan = {schema_version: 1, kind: "release/plan", release_id: input.release_id,
    recorded_at: observation.recordedAt, predecessor_sha256s: [], plan_sha256: planSha256,
    book_id: input.book_id, entries: input.entries};
  const lock = {schema_version: 1, release_id: input.release_id, target_prefix: input.target_prefix,
    manifest_sha256: input.manifest_sha256, pointer_before_sha256: pointerBeforeSha256,
    pointer_before_etag: observation.pointerEtag, plan_sha256: planSha256};
  const pointer = {...observation.pointer, layers: [...observation.pointer.layers, {
    release_id: input.release_id, prefix: input.target_prefix, manifest_sha256: input.manifest_sha256,
  }]};
  return {schema_version: 1, status: "planned" as const, observed_active: observation.pointer, plan, lock, pointer};
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  if (argv.includes("--help") || argv[0] === "help") { process.stdout.write(`${usage()}\n`); return 0; }
  if (argv.includes("--token")) throw new Error("release token is accepted only from the INFINITY_NOTES_RELEASE_TOKEN environment variable");
  const command = argv[0];
  if (!command || !COMMANDS.includes(command)) throw new Error(usage());
  if (command === "curation") {
    if (argv[1] !== "check") throw new Error("usage: release-ops curation check --root <curation-dir> --live <worker-url> [--decisions <reviewed-json>]");
    const root = option(argv, "--root");
    const live = option(argv, "--live");
    if (!root || !live) throw new Error("curation check requires --root and --live");
    const local = validateCuration(resolveOperatorPath(root));
    if (!local.inventory) {
      process.stdout.write(`${JSON.stringify({ok: false, problems: local.problems}, null, 2)}\n`);
      return 1;
    }
    const response = await fetch(`${live.replace(/\/+$/u, "")}/api/books`);
    if (!response.ok) throw new Error(`live catalog request failed ${response.status}`);
    const catalog = await response.json() as {books?: Array<{id?: unknown}>};
    const liveIds = (catalog.books ?? []).map((book) => book.id).filter((id): id is string => typeof id === "string");
    const decisionsPath = option(argv, "--decisions");
    const decisions = decisionsPath
      ? JSON.parse(readFileSync(resolveOperatorPath(decisionsPath), "utf8")) as LiveCatalogDecision[]
      : [];
    const report = reconcileLiveCatalog(local.inventory.catalogIds, liveIds, decisions);
    process.stdout.write(`${JSON.stringify({...report, local_count: local.inventory.catalogIds.length, live_count: liveIds.length}, null, 2)}\n`);
    return report.ok ? 0 : 1;
  }
  const worker = option(argv, "--worker");
  const token = process.env.INFINITY_NOTES_RELEASE_TOKEN;
  if (!worker || !token) throw new Error("release commands require --worker and INFINITY_NOTES_RELEASE_TOKEN environment credential");
  const client = releaseHttpClient({workerUrl: worker, token});
  if (command === "status") {
    const releaseId = option(argv, "--release-id");
    const report = releaseId ? await client.status(releaseId) : await client.lockStatus();
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`); return 0;
  }
  const inputPath = option(argv, "--input");
  if (!inputPath) throw new Error(`${command} requires --input <reviewed-json>`);
  const input = JSON.parse(readFileSync(resolveOperatorPath(inputPath), "utf8"));
  let report: unknown;
  if (command === "plan") {
    const reviewedInput = Array.isArray(input.entries)
      ? input
      : materializeWorkspaceReleaseInput(input, {baseDirectory: operatorWorkingDirectory()});
    const [active, catalog, inventory] = await Promise.all([
      client.activeObservation(), client.catalog(), client.inventory(reviewedInput.target_prefix),
    ]);
    if (!active.etag) throw new Error("Worker did not expose the active pointer etag");
    const planned = buildRemoteAwarePlan(reviewedInput, {pointer: active.pointer, pointerEtag: active.etag,
      liveCatalogIds: (catalog.books ?? []).map((book: {id: string}) => book.id),
      targetInventoryCount: (inventory.entries ?? []).length, recordedAt: new Date().toISOString()});
    report = {...planned, book_id: reviewedInput.book_id,
      ...(Array.isArray(reviewedInput.files) ? {files: reviewedInput.files} : {})};
  } else if (command === "apply") {
    if (typeof input.book_id !== "string" || !input.lock || !Array.isArray(input.files)) {
      throw new Error("apply input requires book_id, lock, and files");
    }
    report = await client.upload(input.book_id, input.lock, input.files);
  } else {
    const endpoint: Record<string, string> = {
      begin: "/api/releases/begin", "verify-target": "/api/releases/verify-target",
      activate: "/api/releases/activate", "verify-pages": "/api/releases/verify-pages",
      "verify-live": "/api/releases/verify-live", close: "/api/releases/close",
      rollback: "/api/releases/rollback", "abort-before-apply": "/api/releases/abort-before-apply",
    };
    report = await client.post(endpoint[command]!, input);
  }
  const output = `${JSON.stringify(report, null, 2)}\n`;
  const outputPath = option(argv, "--output");
  if (outputPath) writeFileSync(resolveOperatorPath(outputPath), output, {flag: "wx", mode: 0o600});
  process.stdout.write(output);
  return 0;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().then((code) => { process.exitCode = code; }).catch((error) => {
    process.stderr.write(`release-ops: ${(error as Error).message.replace(/secret[^\s]*/giu, "[redacted]")}\n`);
    process.exitCode = 1;
  });
}
