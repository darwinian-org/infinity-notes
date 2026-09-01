#!/usr/bin/env node
import {createHash} from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
} from "node:fs";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

import {deriveMilestone} from "../booklib/derive-milestone.mjs";
import {validateLedgers} from "../booklib/validate-ledgers.mjs";
import {
  assertOperatorAuthority,
  assertOperatorPacketOwnerEvidence,
  listActiveWalgitBlockers,
  recordGateRefusal,
} from "./bookops-events.mjs";
import {fetchAndMaterializePacket} from "./git-client.mjs";
import {assertNoContributorAuthority, validatePacketTree} from "./packet-contract.mjs";
import {runOwnerQuoteAudit} from "./quote-audit.mjs";
import {bindSourcePrivate} from "./source-cache.mjs";

const PRINCIPAL_CLASSES = new Set(["contributor", "operator"]);
const PACKET_MODES = new Set(["contributor", "operator"]);
const PRIVATE_PATH = /(?:file:\/\/|\/(?:Users|home|private|tmp)\/[^\s),;]*)/giu;
const BEARER = /(Authorization:\s*Bearer\s+)[^\s]+/giu;

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function packetInventory(root) {
  const files = [];
  const hash = createHash("sha256");
  const walk = (directory, prefix = "") => {
    for (const entry of readdirSync(directory, {withFileTypes: true})
      .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      const absolute = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`packet inventory refuses symlink: ${path}`);
      if (entry.isDirectory()) walk(absolute, path);
      else if (entry.isFile()) {
        const bytes = readFileSync(absolute);
        files.push({bytes: bytes.byteLength, path, sha256: sha256(bytes)});
        hash.update(path);
        hash.update("\0");
        hash.update(bytes);
        hash.update("\0");
      } else {
        throw new Error(`packet inventory refuses non-regular entry: ${path}`);
      }
    }
  };
  walk(root);
  return {files, packetSha256: hash.digest("hex")};
}

function redactMessage(value, sensitiveValues = []) {
  let message = String(value ?? "unknown failure").replace(BEARER, "$1[REDACTED]");
  for (const sensitive of sensitiveValues) {
    if (typeof sensitive === "string" && sensitive) message = message.split(sensitive).join("[REDACTED]");
  }
  return message.replace(PRIVATE_PATH, "[REDACTED]");
}

function exactErrors(error, sensitiveValues) {
  if (Array.isArray(error)) return error.map((entry) => redactMessage(entry, sensitiveValues));
  if (error instanceof Error) return [redactMessage(error.message, sensitiveValues)];
  return [redactMessage(error, sensitiveValues)];
}

export function lintPacketForPrincipal({packetRoot, packetMode, slug}) {
  const result = validatePacketTree({mode: packetMode, root: packetRoot, slug});
  if (packetMode === "contributor") assertNoContributorAuthority({root: packetRoot});
  return result;
}

function defaultRoots(input) {
  const repositoryRoot = resolve(input.repositoryRoot ?? process.cwd());
  const runtimeRoot = resolve(input.runtimeRoot ?? join(repositoryRoot, ".infinity-notes", "bookops"));
  return {
    cacheRoot: resolve(input.cacheRoot ?? join(repositoryRoot, ".infinity-notes", "source-cache")),
    repositoryRoot,
    rightsRoot: resolve(input.rightsRoot ?? join(runtimeRoot, "rights-grants")),
    runtimeRoot,
  };
}

export function createDefaultEffects(input, dependencies = {}) {
  const roots = defaultRoots(input);
  const fetchPacket = dependencies.fetchAndMaterializePacket ?? fetchAndMaterializePacket;
  return {
    async fetchAndInspect() {
      if (typeof input.baseUrl !== "string" || !input.baseUrl) throw new Error("Walgit base URL is required");
      if (!input.tokenSource) throw new Error("a protected Walgit token source is required");
      const jobRoot = mkdtempSync(join(tmpdir(), "walgit-publish-job-"));
      const destination = join(jobRoot, "packet");
      try {
        const fetched = await fetchPacket({
          baseUrl: input.baseUrl,
          destination,
          sha: input.sha,
          slug: input.slug,
          tokenSource: input.tokenSource,
        });
        const inventory = packetInventory(destination);
        return {...fetched, ...inventory, destination, jobRoot};
      } catch (error) {
        rmSync(jobRoot, {recursive: true, force: true});
        throw error;
      }
    },
    lintPacket({packet}) {
      return lintPacketForPrincipal({
        packetMode: input.packetMode,
        packetRoot: packet.destination,
        slug: input.slug,
      });
    },
    verifyOwnerAuthority({packet}) {
      if (input.packetMode === "contributor") return {status: "contributor-authority-refused"};
      return assertOperatorPacketOwnerEvidence({
        packetRoot: packet.destination,
        packetSha256: packet.packetSha256,
        rightsRoot: roots.rightsRoot,
        runtimeRoot: roots.runtimeRoot,
        slug: input.slug,
      });
    },
    bindSource({packet}) {
      return bindSourcePrivate({
        cacheRoot: roots.cacheRoot,
        operatorWorkspace: input.packetMode === "operator" ? input.operatorWorkspace ?? null : null,
        packetRoot: packet.destination,
      });
    },
    quoteAudit({packet}) {
      return runOwnerQuoteAudit({
        mode: input.packetMode,
        operatorWorkspace: input.packetMode === "operator" ? input.operatorWorkspace ?? null : null,
        packetRoot: packet.destination,
      });
    },
    validateLedgers({packet}) {
      return validateLedgers({book: packet.destination, release: true});
    },
    deriveMilestone({packet}) {
      return deriveMilestone({book: packet.destination, release: true});
    },
    reconcileHandoff({packet, milestone}) {
      return assertOperatorAuthority({
        expectedMilestone: milestone,
        packetRoot: packet.destination,
        packetSha256: packet.packetSha256,
        rightsRoot: roots.rightsRoot,
        runtimeRoot: roots.runtimeRoot,
        slug: input.slug,
      });
    },
    assertNoActiveBlockers() {
      const active = listActiveWalgitBlockers(roots.runtimeRoot, input.slug);
      if (active.length > 0) {
        throw new Error(`active BookOps blockers: ${active.map((blocker) => blocker.blocker_id).join(", ")}`);
      }
      return {active: []};
    },
    recordRefusal({packet, gate, errors}) {
      return recordGateRefusal({
        errors,
        gate,
        packetSha256: packet.packetSha256,
        runtimeRoot: roots.runtimeRoot,
        sha: input.sha,
        slug: input.slug,
      });
    },
    releaseSeam({packet, milestone}) {
      return {
        dossier: {
          milestone,
          packet_sha256: packet.packetSha256,
          release_source: {kind: "walgit", sha: input.sha, slug: input.slug},
        },
        status: "awaiting-production-approval",
      };
    },
    cleanup({packet}) {
      if (packet?.jobRoot) rmSync(packet.jobRoot, {recursive: true, force: true});
    },
  };
}

const STAGES = [
  ["fetch-inspect", "fetchAndInspect"],
  ["packet-lint", "lintPacket"],
  ["owner-authority", "verifyOwnerAuthority"],
  ["source-bind", "bindSource"],
  ["quote-audit", "quoteAudit"],
  ["ledger-validation", "validateLedgers"],
  ["milestone-derivation", "deriveMilestone"],
];

export async function runPublishJob(input, providedEffects = null) {
  if (!PRINCIPAL_CLASSES.has(input.principalClass)) {
    throw new Error(`invalid principal class: ${String(input.principalClass)}`);
  }
  if (!PACKET_MODES.has(input.packetMode) || input.packetMode !== input.principalClass) {
    throw new Error("packet mode must exactly match the principal class");
  }
  const effects = providedEffects ?? createDefaultEffects(input);
  let packet = null;
  let ledger = null;
  const sensitive = [
    input.operatorWorkspace,
    input.cacheRoot,
    input.runtimeRoot,
    input.rightsRoot,
    input.tokenFile,
  ].filter(Boolean);

  const refuse = async (gate, errors) => {
    const exact = exactErrors(errors, [...sensitive, packet?.destination, packet?.jobRoot].filter(Boolean));
    let refusal = null;
    if (input.apply === true && packet?.packetSha256 && effects.recordRefusal) {
      try {
        refusal = await effects.recordRefusal({errors: exact, gate, input, packet});
      } catch (error) {
        return {
          errors: [...exact, ...exactErrors(error, sensitive)],
          gate,
          packetSha256: packet.packetSha256,
          refusal: null,
          status: "refused",
        };
      }
    }
    return {
      errors: exact,
      gate,
      packetSha256: packet?.packetSha256 ?? null,
      refusal,
      sha: input.sha,
      slug: input.slug,
      status: "refused",
    };
  };

  try {
    for (const [gate, effectName] of STAGES) {
      try {
        const value = await effects[effectName]({input, ledger, packet});
        if (effectName === "fetchAndInspect") packet = value;
        if (effectName === "validateLedgers") ledger = value;
        if (effectName === "verifyOwnerAuthority" && input.principalClass === "contributor") {
          return await refuse("owner-evidence-missing", [
            "contributor packet requires private owner evidence before source binding",
          ]);
        }
        if (effectName === "deriveMilestone") {
          const milestone = value;
          if (milestone?.firstBlocker) {
            return await refuse(milestone.firstBlocker.milestone, milestone.firstBlocker.errors);
          }
          if (milestone?.milestone !== "release-eligible") {
            return await refuse("release-eligible", [`derived milestone is ${String(milestone?.milestone ?? "none")}`]);
          }
          if (Array.isArray(ledger?.errors) && ledger.errors.length > 0) {
            return await refuse("ledger-validation", ledger.errors);
          }
        }
      } catch (error) {
        return await refuse(gate, error);
      }
    }

    if (input.slug === "onboard-dry-run") {
      return await refuse("release-denied", ["onboard-dry-run is a refusal-only fixture and may never publish"]);
    }
    if (input.principalClass === "contributor") {
      return await refuse("release-denied", ["contributor packets cannot publish in v1"]);
    }

    try {
      await effects.reconcileHandoff({input, ledger, milestone: "release-eligible", packet});
    } catch (error) {
      return await refuse("handoff-reconciliation", error);
    }
    try {
      const blockers = await effects.assertNoActiveBlockers({input, packet});
      const active = Array.isArray(blockers) ? blockers : blockers?.active;
      if (Array.isArray(active) && active.length > 0) {
        return await refuse("active-blockers", active.map((blocker) =>
          typeof blocker === "string" ? blocker : blocker.blocker_id ?? blocker.reason));
      }
    } catch (error) {
      return await refuse("active-blockers", error);
    }
    try {
      const release = await effects.releaseSeam({input, ledger, milestone: "release-eligible", packet});
      return {
        ...release,
        packetSha256: packet.packetSha256,
        sha: input.sha,
        slug: input.slug,
      };
    } catch (error) {
      return await refuse("release-seam", error);
    }
  } finally {
    await effects.cleanup?.({input, ledger, packet});
  }
}

function tokenSourceFromFile(path) {
  const tokenPath = resolve(path);
  const stats = lstatSync(tokenPath, {throwIfNoEntry: false});
  if (!stats?.isFile() || (stats.mode & 0o077) !== 0) {
    throw new Error("Walgit token file must be a mode-0600 regular file");
  }
  return async () => readFileSync(tokenPath, "utf8").trim();
}

export function tokenSourceFromEnvironment(name, environment = process.env) {
  if (typeof name !== "string" || !/^[A-Z][A-Z0-9_]{0,127}$/u.test(name)) {
    throw new Error("Walgit token environment variable name is invalid");
  }
  return async () => {
    const token = environment[name];
    if (typeof token !== "string" || !token.trim()) {
      throw new Error("configured Walgit token environment variable is empty");
    }
    return token.trim();
  };
}

function parseArgs(argv) {
  const options = {apply: null};
  const valueOptions = new Set([
    "--base-url",
    "--cache-root",
    "--operator-workspace",
    "--principal-class",
    "--rights-root",
    "--runtime-root",
    "--sha",
    "--slug",
    "--token-file",
    "--token-env",
  ]);
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--apply" || argument === "--dry-run") {
      if (options.apply !== null) throw new Error("choose exactly one of --dry-run or --apply");
      options.apply = argument === "--apply";
      continue;
    }
    if (valueOptions.has(argument)) {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) throw new Error(`${argument} requires a value`);
      options[argument.slice(2).replaceAll("-", "_")] = value;
      index += 1;
      continue;
    }
    throw new Error(`unknown argument: ${argument}`);
  }
  if (!options.slug || !options.sha || !options.principal_class || options.apply === null) {
    throw new Error("usage: publish-from-walgit.mjs --slug <id> --sha <full-sha> --principal-class <contributor|operator> (--dry-run|--apply)");
  }
  const baseUrl = options.base_url
    ?? process.env.WALGIT_BASE_URL
    ?? (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}/books` : undefined);
  const tokenFile = options.token_file ?? process.env.WALGIT_TOKEN_FILE;
  const tokenEnv = options.token_env
    ?? process.env.WALGIT_TOKEN_ENV
    ?? (options.slug === "onboard-dry-run" ? "WALGIT_TOKEN_ONBOARD_DRY_RUN" : undefined);
  return {
    apply: options.apply,
    baseUrl,
    cacheRoot: options.cache_root,
    operatorWorkspace: options.operator_workspace,
    packetMode: options.principal_class,
    principalClass: options.principal_class,
    rightsRoot: options.rights_root,
    runtimeRoot: options.runtime_root,
    sha: options.sha,
    slug: options.slug,
    tokenFile,
    tokenSource: tokenFile
      ? tokenSourceFromFile(tokenFile)
      : tokenEnv
        ? tokenSourceFromEnvironment(tokenEnv)
        : null,
  };
}

export async function main(argv = process.argv.slice(2)) {
  try {
    const result = await runPublishJob(parseArgs(argv));
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return result.status === "refused" ? 1 : 0;
  } catch (error) {
    process.stderr.write(`publish-from-walgit: ${redactMessage(error.message)}\n`);
    return 2;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = await main();
}
