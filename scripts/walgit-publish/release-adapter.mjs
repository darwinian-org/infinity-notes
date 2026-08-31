import {createHash, randomUUID} from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import {dirname, join, resolve} from "node:path";

import {canonicalJson} from "./bookops-events.mjs";

const SHA1 = /^[a-f0-9]{40}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,127}$/u;

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function checkedIdentity(identity) {
  if (
    !identity || typeof identity !== "object"
    || !SAFE_ID.test(identity.releaseId ?? "")
    || !SAFE_ID.test(identity.slug ?? "")
    || !SHA1.test(identity.sha ?? "")
    || !SHA256.test(identity.packetSha256 ?? "")
    || !SHA1.test(identity.frontendCommit ?? "")
    || !new Set(["addition", "replacement"]).has(identity.releaseType)
  ) throw new Error("release identity is incomplete or unsafe");
  return {
    frontendCommit: identity.frontendCommit,
    packetSha256: identity.packetSha256,
    releaseId: identity.releaseId,
    releaseType: identity.releaseType,
    sha: identity.sha,
    slug: identity.slug,
  };
}

export function releaseInputSha256(identity) {
  return sha256(canonicalJson(checkedIdentity(identity)));
}

function journalPath(runtimeRoot, releaseId) {
  if (!SAFE_ID.test(releaseId ?? "")) throw new Error("release id is unsafe");
  return join(resolve(runtimeRoot), "bookops", "walgit-releases", releaseId, "journal.json");
}

function journalCore(journal) {
  const {transitionSha256, ...core} = journal;
  return core;
}

function verifyJournal(journal) {
  if (
    journal?.schema_version !== 1
    || !journal.identity
    || journal.inputSha256 !== releaseInputSha256(journal.identity)
    || journal.transitionSha256 !== sha256(canonicalJson(journalCore(journal)))
  ) throw new Error("release journal is invalid or edited");
  return journal;
}

export function readReleaseJournal({runtimeRoot, releaseId}) {
  const path = journalPath(runtimeRoot, releaseId);
  if (!existsSync(path)) return null;
  return verifyJournal(JSON.parse(readFileSync(path, "utf8")));
}

function writeJournal(runtimeRoot, journal) {
  const path = journalPath(runtimeRoot, journal.identity.releaseId);
  mkdirSync(dirname(path), {recursive: true, mode: 0o700});
  const record = {...journal};
  record.transitionSha256 = sha256(canonicalJson(journalCore(record)));
  const temporary = join(dirname(path), `.journal-${randomUUID()}`);
  writeFileSync(temporary, `${JSON.stringify(record, null, 2)}\n`, {flag: "wx", mode: 0o600});
  renameSync(temporary, path);
  return verifyJournal(JSON.parse(readFileSync(path, "utf8")));
}

function initialJournal(identity) {
  return {
    evidence: {},
    identity,
    inputSha256: releaseInputSha256(identity),
    previousTransitionSha256: null,
    schema_version: 1,
    state: null,
    updatedAt: new Date().toISOString(),
  };
}

function transition({runtimeRoot, journal, state, evidence = journal.evidence, onTransition}) {
  const next = writeJournal(runtimeRoot, {
    ...journal,
    evidence,
    previousTransitionSha256: journal.transitionSha256 ?? null,
    state,
    updatedAt: new Date().toISOString(),
  });
  onTransition?.(state, next);
  return next;
}

export async function runReleaseAdapter({
  runtimeRoot,
  identity: rawIdentity,
  approval = null,
  onTransition = null,
}, effects) {
  const identity = checkedIdentity(rawIdentity);
  let journal = readReleaseJournal({runtimeRoot, releaseId: identity.releaseId});
  if (journal && canonicalJson(journal.identity) !== canonicalJson(identity)) {
    throw new Error("release journal identity drift");
  }
  if (journal?.state === "release-incident") {
    return {status: "release-incident", lockRetained: true, reason: journal.evidence.incident};
  }
  if (journal?.state === "live-verified" && journal.evidence.closureEventId) {
    return {status: "already-live-verified", inputSha256: journal.inputSha256};
  }
  journal ??= initialJournal(identity);

  if (journal.state === null) {
    const preflight = await effects.preflight({identity});
    if (preflight?.status === "already-live-verified") {
      return {status: "already-live-verified", inputSha256: journal.inputSha256};
    }
    journal = transition({runtimeRoot, journal, state: "preflighted", evidence: {...journal.evidence, preflight}, onTransition});
  }
  if (journal.state === "preflighted") {
    journal = transition({runtimeRoot, journal, state: "awaiting-production-approval", onTransition});
  }
  if (journal.state === "awaiting-production-approval") {
    if (approval?.approved !== true || approval.inputSha256 !== journal.inputSha256) {
      return {status: "awaiting-production-approval", inputSha256: journal.inputSha256};
    }
    try {
      const lock = await effects.lock({identity, inputSha256: journal.inputSha256});
      journal = transition({runtimeRoot, journal, state: "locked", evidence: {...journal.evidence, ...lock, uploadedKeys: []}, onTransition});
    } catch (error) {
      if (error?.code === "LOCK_HELD") return {status: "blocked", reason: error.message};
      throw error;
    }
  }
  if (journal.state === "locked") {
    const uploadedKeys = [...(journal.evidence.uploadedKeys ?? [])];
    const upload = await effects.upload({
      identity,
      uploadedKeys,
      async onChunk(key) {
        if (uploadedKeys.includes(key)) return;
        uploadedKeys.push(key);
        uploadedKeys.sort();
        journal = transition({
          runtimeRoot, journal, state: "locked",
          evidence: {...journal.evidence, uploadedKeys: [...uploadedKeys]},
          onTransition,
        });
      },
    });
    journal = transition({runtimeRoot, journal, state: "uploaded", evidence: {...journal.evidence, ...upload, uploadedKeys}, onTransition});
  }
  if (journal.state === "uploaded") {
    const verified = await effects.targetVerify({identity, journal});
    journal = transition({runtimeRoot, journal, state: "target-verified", evidence: {...journal.evidence, ...verified}, onTransition});
  }
  if (journal.state === "target-verified") {
    const activated = await effects.activate({identity, journal});
    journal = transition({runtimeRoot, journal, state: "activated", evidence: {...journal.evidence, ...activated}, onTransition});
  }
  if (journal.state === "activated") {
    journal = transition({runtimeRoot, journal, state: "awaiting-pages", onTransition});
  }
  if (journal.state === "awaiting-pages") {
    let pages;
    try {
      pages = await effects.deployPages({identity, journal});
    } catch (error) {
      journal = transition({runtimeRoot, journal, state: "release-incident", evidence: {...journal.evidence, incident: error.message, lockRetained: true}, onTransition});
      return {status: "release-incident", lockRetained: true, reason: error.message};
    }
    journal = transition({runtimeRoot, journal, state: "awaiting-live-verification", evidence: {...journal.evidence, ...pages}, onTransition});
  }
  if (journal.state === "awaiting-live-verification") {
    let live;
    try {
      live = await effects.liveVerify({identity, journal});
    } catch (error) {
      journal = transition({runtimeRoot, journal, state: "release-incident", evidence: {...journal.evidence, incident: error.message, lockRetained: true}, onTransition});
      return {status: "release-incident", lockRetained: true, reason: error.message};
    }
    journal = transition({runtimeRoot, journal, state: "live-verified", evidence: {...journal.evidence, ...live, closureEventId: null}, onTransition});
  }
  if (journal.state === "live-verified" && !journal.evidence.closureEventId) {
    const closure = await effects.appendClosure({identity, journal});
    journal = transition({runtimeRoot, journal, state: "live-verified", evidence: {...journal.evidence, ...closure, closureEventId: closure.eventId}, onTransition});
  }
  return {status: "live-verified", inputSha256: journal.inputSha256, evidence: journal.evidence};
}
