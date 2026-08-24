import {releaseHttpClient} from "./http-client.ts";
import {createHash} from "node:crypto";
import {readFileSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {reconcileLiveCatalog, validateCuration, type LiveCatalogDecision} from "./curation.ts";

const COMMANDS = ["plan", "begin", "apply", "verify-target", "activate", "verify-pages", "verify-live", "close", "rollback", "abort-before-apply", "status", "curation"];

function usage(): string {
  return `usage: release-ops <${COMMANDS.join("|")}> [options]\n\nPlan is read-only. Every remote mutation is a separate reviewed command.`;
}

function option(argv: string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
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
    const local = validateCuration(resolve(root));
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
      ? JSON.parse(readFileSync(resolve(decisionsPath), "utf8")) as LiveCatalogDecision[]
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
  const input = JSON.parse(readFileSync(resolve(inputPath), "utf8"));
  let report: unknown;
  if (command === "plan") {
    const active = await client.active();
    const core = {...input, observed_active: active, status: "planned"};
    report = {...core, plan_sha256: createHash("sha256").update(JSON.stringify(core)).digest("hex")};
  } else if (command === "apply") {
    if (typeof input.book_id !== "string" || !input.plan || !Array.isArray(input.files)) {
      throw new Error("apply input requires book_id, plan, and files");
    }
    report = await client.upload(input.book_id, input.plan, input.files);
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
  if (outputPath) writeFileSync(resolve(outputPath), output, {flag: "wx", mode: 0o600});
  process.stdout.write(output);
  return 0;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().then((code) => { process.exitCode = code; }).catch((error) => {
    process.stderr.write(`release-ops: ${(error as Error).message.replace(/secret[^\s]*/giu, "[redacted]")}\n`);
    process.exitCode = 1;
  });
}
