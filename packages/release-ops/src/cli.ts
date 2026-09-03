// ABOUTME: The release-runner CLI: run/resume a release from an approved packet dossier, or abort, roll back, and reconstruct one from its records.
// ABOUTME: Tokens come from mode-0600 files; run and resume stay refused until the Pages and live verification seams are wired.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tokenSourceFromFile } from "../../../scripts/walgit-publish/publish-from-walgit.mjs";
import type { Dossier } from "./custody.ts";
import { applyPreChainBackfill, planPreChainBackfill } from "./pre-chain.ts";
import { RunnerError, abortRelease, reconstructRelease, rollbackRelease, runRelease } from "./runner.ts";
import { WorkerRemote } from "./worker-remote.ts";

export type Verb = "run" | "resume" | "abort" | "rollback" | "reconstruct" | "backfill-pre-chain";
const VERBS: Verb[] = ["run", "resume", "abort", "rollback", "reconstruct", "backfill-pre-chain"];
const RELEASE_ID = /^[a-z0-9][a-z0-9-]{0,127}$/;
const SHA1 = /^[a-f0-9]{40}$/;

export interface CliArgs {
  verb: Verb;
  release: string;
  worker: string;
  tokenFile: string;
  releasesRoot: string;
  pointerKey: string;
  bookopsRoot: string;
  dossier?: string;
  walgit?: string;
  walgitTokenFile?: string;
  frontendCommit?: string;
  validatorCommit?: string;
  deploymentUrl?: string;
  dryRun: boolean;
  apply: boolean;
}

const BOOLEAN_FLAGS = new Set(["--dry-run", "--apply"]);
const FLAGS = new Set([
  "--dossier", "--release", "--worker", "--token-file", "--walgit", "--walgit-token-file",
  "--frontend-commit", "--validator-commit", "--deployment-url", "--bookops-root", "--releases-root", "--pointer-key",
]);

export const usage = `usage: release-runner <verb> [flags]
  run|resume  --dossier <path> --release <id> --worker <url> --token-file <path> --walgit <url> --walgit-token-file <path>
              --frontend-commit <sha> --deployment-url <url> [--validator-commit <sha>]
  abort       --release <id> --worker <url> --token-file <path>
  rollback    --release <id> --worker <url> --token-file <path>
  reconstruct --release <id> --worker <url> --token-file <path>
  backfill-pre-chain --dry-run|--apply --worker <url> --token-file <path>
  common      [--bookops-root <dir>] [--releases-root <prefix>] [--pointer-key <key>]`;

export function parseArgs(argv: string[]): CliArgs {
  const [verb, ...rest] = argv;
  if (!verb || !VERBS.includes(verb as Verb)) throw new Error(`a verb is required: ${VERBS.join(", ")}`);
  const values = new Map<string, string>();
  const switches = new Set<string>();
  for (let i = 0; i < rest.length; i += 1) {
    const flag = rest[i]!;
    if (BOOLEAN_FLAGS.has(flag)) { switches.add(flag); continue; }
    const value = rest[i + 1];
    if (!FLAGS.has(flag)) throw new Error(`unknown flag ${flag}`);
    if (value === undefined || value.startsWith("--")) throw new Error(`${flag} requires a value`);
    values.set(flag, value);
    i += 1;
  }
  const required = (flag: string): string => {
    const value = values.get(flag);
    if (!value) throw new Error(`${flag} is required for ${verb}`);
    return value;
  };
  const backfill = verb === "backfill-pre-chain";
  const release = backfill ? "" : required("--release");
  if (!backfill && !RELEASE_ID.test(release)) throw new Error("--release must be a lowercase release id");
  if (backfill && switches.has("--dry-run") === switches.has("--apply")) throw new Error("backfill-pre-chain requires exactly one of --dry-run or --apply");
  const args: CliArgs = {
    verb: verb as Verb,
    release,
    dryRun: switches.has("--dry-run"),
    apply: switches.has("--apply"),
    worker: required("--worker").replace(/\/$/, ""),
    tokenFile: required("--token-file"),
    releasesRoot: values.get("--releases-root") ?? "infinity-notes/releases",
    pointerKey: values.get("--pointer-key") ?? "infinity-notes/active-release.json",
    bookopsRoot: values.get("--bookops-root") ?? ".infinity-notes/bookops",
  };
  if (verb === "run" || verb === "resume") {
    args.dossier = required("--dossier");
    args.walgit = required("--walgit").replace(/\/$/, "");
    args.walgitTokenFile = required("--walgit-token-file");
    args.frontendCommit = required("--frontend-commit");
    if (!SHA1.test(args.frontendCommit)) throw new Error("--frontend-commit must be a full lowercase commit sha");
    args.deploymentUrl = required("--deployment-url");
    const validator = values.get("--validator-commit");
    if (validator !== undefined) {
      if (!SHA1.test(validator)) throw new Error("--validator-commit must be a full lowercase commit sha");
      args.validatorCommit = validator;
    }
  }
  return args;
}

/** run and resume need the Pages marker probe (T9) and live digests (T10) before they can be trusted end to end. */
export function assertVerbEnabled(verb: Verb): void {
  if (verb === "run" || verb === "resume") {
    throw new Error("run and resume are not enabled yet: Pages verification (T9) and live verification (T10) must be wired first; abort, rollback, and reconstruct are available");
  }
}

const resumeCommandFor = (args: CliArgs): string =>
  ["release-runner resume", `--dossier ${args.dossier}`, `--release ${args.release}`, `--worker ${args.worker}`, `--token-file ${args.tokenFile}`,
    `--walgit ${args.walgit}`, `--walgit-token-file ${args.walgitTokenFile}`, `--frontend-commit ${args.frontendCommit}`,
    `--deployment-url ${args.deploymentUrl}`].join(" ");

export async function main(argv: string[]): Promise<number> {
  let args: CliArgs;
  try {
    args = parseArgs(argv);
    assertVerbEnabled(args.verb);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n${usage}\n`);
    return 2;
  }
  const remote = new WorkerRemote({baseUrl: args.worker, releasesRoot: args.releasesRoot, pointerKey: args.pointerKey, tokenFile: args.tokenFile});
  const verb = {remote, releasesRoot: args.releasesRoot, pointerKey: args.pointerKey, releaseId: args.release, log: (line: string) => process.stderr.write(`${line}\n`)};
  try {
    switch (args.verb) {
      case "abort": process.stdout.write(`${JSON.stringify(await abortRelease(verb), null, 2)}\n`); return 0;
      case "rollback": process.stdout.write(`${JSON.stringify(await rollbackRelease(verb), null, 2)}\n`); return 0;
      case "reconstruct": process.stdout.write(`${JSON.stringify(await reconstructRelease(verb), null, 2)}\n`); return 0;
      case "backfill-pre-chain": {
        const plan = await planPreChainBackfill({remote, releasesRoot: args.releasesRoot, pointerKey: args.pointerKey, now: () => new Date().toISOString()});
        const summary = {pointer_sha256: plan.pointerSha256, layers: plan.layers, records: plan.records.map(({releaseId, status, sha256}) => ({release_id: releaseId, status, sha256}))};
        if (args.dryRun) { process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`); return 0; }
        const applied = await applyPreChainBackfill(plan, {remote, releasesRoot: args.releasesRoot});
        process.stdout.write(`${JSON.stringify({...summary, ...applied}, null, 2)}\n`);
        return 0;
      }
      case "run": case "resume": {
        const dossier = JSON.parse(readFileSync(resolve(args.dossier!), "utf8")) as Dossier;
        const outcome = await runRelease({
          dossier, releaseId: args.release,
          frontendCommit: args.frontendCommit!,
          validatorCommit: args.validatorCommit ?? execFileSync("git", ["rev-parse", "HEAD"], {encoding: "utf8"}).trim(),
          deploymentUrl: args.deploymentUrl!,
          remote, releasesRoot: args.releasesRoot, pointerKey: args.pointerKey,
          custody: {baseUrl: args.walgit!, tokenSource: tokenSourceFromFile(args.walgitTokenFile!)},
          verifyPages: async () => { throw new RunnerError("pages-verification-unavailable", "the frontend build-commit marker probe lands with T9"); },
          verifyLive: async () => { throw new RunnerError("live-verification-unavailable", "live verification digests land with T10"); },
          bookops: {runtimeRoot: resolve(args.bookopsRoot)},
          resumeCommand: resumeCommandFor(args),
          log: verb.log,
        });
        process.stdout.write(`${JSON.stringify(outcome, null, 2)}\n`);
        return outcome.status === "incident" ? 3 : 0;
      }
    }
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
