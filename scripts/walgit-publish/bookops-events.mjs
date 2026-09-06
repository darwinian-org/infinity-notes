import {createHash} from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import {join, resolve} from "node:path";

import {validateGrantMirror, validateOwnerGrantBinding} from "./owner-rights.mjs";

const SLUG = /^[a-z0-9][a-z0-9-]{0,127}$/u;
const SHA256 = /^[0-9a-f]{64}$/u;
const SHA1 = /^[0-9a-f]{40}$/u;
// The owner's principals. An observation under either would let a contributor's bytes
// borrow the authority the separation exists to withhold.
const RESERVED_OBSERVATION_PRINCIPALS = new Set(["me", "edge-hop"]);
const HANDOFF_BOUND_PATHS = [
  "book-build/book-config.json",
  "book-build/book-profile.json",
  "book-build/claim-ledger.json",
  "book-build/coverage-ledger.json",
  "book-build/source-manifest.json",
  "book-build/source-unit-map.json",
  "book-build/thread-skeleton.json",
  "book-build/visual-inventory.json",
];

export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) =>
    `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function validateSlug(slug) {
  if (!SLUG.test(slug)) throw new Error(`invalid BookOps presentation slug: ${String(slug)}`);
}

function readJson(path, label = path) {
  try {
    const value = JSON.parse(readFileSync(path, "utf8"));
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("root must be an object");
    }
    return value;
  } catch (error) {
    throw new Error(`${label} is not valid object JSON: ${error.message}`);
  }
}

function eventDirectory(runtimeRoot, slug) {
  validateSlug(slug);
  return join(resolve(runtimeRoot), "events", "presentations", slug);
}

function eventHash(event) {
  return sha256(canonicalJson(event));
}

function readEventEntries(runtimeRoot, slug) {
  const directory = eventDirectory(runtimeRoot, slug);
  if (!existsSync(directory)) return {directory, entries: []};
  const entries = readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .map((name) => {
      const event = readJson(join(directory, name), `BookOps event ${name}`);
      const contentHash = eventHash(event);
      if (!SHA256.test(event.event_id ?? "") || name !== `${event.event_id}--${contentHash}.json`) {
        throw new Error(`BookOps event filename or content hash mismatch: ${name}`);
      }
      if (event.scope_id !== `presentations/${slug}` || event.kind !== "event" || event.schema_version !== 1) {
        throw new Error(`BookOps event scope or contract mismatch: ${name}`);
      }
      return {contentHash, event, name};
    });
  return {directory, entries};
}

function orderedChain(runtimeRoot, slug) {
  const {directory, entries} = readEventEntries(runtimeRoot, slug);
  if (entries.length === 0) return {directory, entries: [], head: null, ordered: []};
  const byId = new Map();
  for (const entry of entries) {
    if (byId.has(entry.event.event_id)) throw new Error(`duplicate BookOps event id ${entry.event.event_id}`);
    byId.set(entry.event.event_id, entry);
  }
  const roots = entries.filter(({event}) => event.predecessor_id === null);
  if (roots.length !== 1) throw new Error(`BookOps event chain requires one genesis event, found ${roots.length}`);
  const successors = new Map();
  for (const entry of entries) {
    const predecessorId = entry.event.predecessor_id;
    if (predecessorId === null) {
      if (entry.event.predecessor_sha256 !== null) throw new Error("BookOps genesis event has a predecessor hash");
      continue;
    }
    const predecessor = byId.get(predecessorId);
    if (!predecessor || predecessor.contentHash !== entry.event.predecessor_sha256) {
      throw new Error(`BookOps event predecessor gap or hash drift: ${predecessorId}`);
    }
    if (successors.has(predecessorId)) throw new Error(`BookOps event chain fork at ${predecessorId}`);
    successors.set(predecessorId, entry);
  }
  const ordered = [];
  let current = roots[0];
  const visited = new Set();
  while (current) {
    if (visited.has(current.event.event_id)) throw new Error("BookOps event chain contains a cycle");
    visited.add(current.event.event_id);
    ordered.push(current);
    current = successors.get(current.event.event_id);
  }
  if (visited.size !== entries.length) throw new Error("BookOps event chain contains unreachable events");
  return {directory, entries, head: ordered.at(-1), ordered};
}

export function listBookOpsEvents(runtimeRoot, slug) {
  return orderedChain(runtimeRoot, slug).ordered.map(({event}) => event);
}

function exactCreate(path, value) {
  const bytes = Buffer.from(`${canonicalJson(value)}\n`);
  mkdirSync(join(path, ".."), {recursive: true, mode: 0o700});
  if (existsSync(path)) {
    if (!readFileSync(path).equals(bytes)) throw new Error(`durable BookOps record conflicts at ${path}`);
    return "existing";
  }
  writeFileSync(path, bytes, {flag: "wx", mode: 0o600});
  if (!readFileSync(path).equals(bytes) || (lstatSync(path).mode & 0o777) !== 0o600) {
    throw new Error(`durable BookOps record read-back failed at ${path}`);
  }
  return "created";
}

export function appendBookOpsEvent({
  runtimeRoot,
  slug,
  eventId,
  payloadType,
  payload,
  recordedAt,
}) {
  validateSlug(slug);
  if (!SHA256.test(eventId)) throw new Error("BookOps event id must be a lowercase SHA-256 digest");
  if (typeof payloadType !== "string" || !payloadType.trim()) throw new Error("BookOps payload type is required");
  if (typeof recordedAt !== "string" || Number.isNaN(Date.parse(recordedAt))) {
    throw new Error("BookOps event recordedAt must be a valid timestamp");
  }
  const initial = orderedChain(runtimeRoot, slug);
  const existing = initial.entries.find(({event}) => event.event_id === eventId);
  if (existing) {
    if (existing.event.payload_type !== payloadType || canonicalJson(existing.event.payload) !== canonicalJson(payload)) {
      throw new Error(`BookOps event ${eventId} exists with different evidence`);
    }
    return {eventId, record: existing.event, status: "existing"};
  }

  mkdirSync(initial.directory, {recursive: true, mode: 0o700});
  const lock = join(initial.directory, ".walgit-event.lock");
  mkdirSync(lock);
  try {
    const chain = orderedChain(runtimeRoot, slug);
    const afterLock = chain.entries.find(({event}) => event.event_id === eventId);
    if (afterLock) {
      if (afterLock.event.payload_type !== payloadType || canonicalJson(afterLock.event.payload) !== canonicalJson(payload)) {
        throw new Error(`BookOps event ${eventId} exists with different evidence`);
      }
      return {eventId, record: afterLock.event, status: "existing"};
    }
    const record = {
      event_id: eventId,
      kind: "event",
      payload,
      payload_type: payloadType,
      predecessor_id: chain.head?.event.event_id ?? null,
      predecessor_sha256: chain.head?.contentHash ?? null,
      recorded_at: recordedAt,
      schema_version: 1,
      scope_id: `presentations/${slug}`,
    };
    const contentHash = eventHash(record);
    exactCreate(join(chain.directory, `${eventId}--${contentHash}.json`), record);
    orderedChain(runtimeRoot, slug);
    return {eventId, record, status: "appended"};
  } finally {
    rmSync(lock, {recursive: true, force: true});
  }
}

export function appendOperatorStagingEvent({
  runtimeRoot,
  slug,
  packetSha256,
  sourceCorpusSha256,
  principal,
  now = () => new Date(),
}) {
  if (principal !== "me") throw new Error("operator staging events require principal me");
  if (!SHA256.test(packetSha256) || !SHA256.test(sourceCorpusSha256)) {
    throw new Error("operator staging event requires packet and source SHA-256 digests");
  }
  const identity = {
    kind: "walgit/operator-packet-staged",
    packet_sha256: packetSha256,
    presentation_id: slug,
    principal,
    source_corpus_sha256: sourceCorpusSha256,
  };
  const eventId = sha256(canonicalJson(identity));
  const payload = {schema_version: 1, ...identity};
  const result = appendBookOpsEvent({
    eventId,
    payload,
    payloadType: "walgit-operator-packet-staged",
    recordedAt: now().toISOString(),
    runtimeRoot,
    slug,
  });
  return {eventId, status: result.status === "appended" ? "appended" : "existing"};
}

/**
 * Records that the publish job fetched a non-owner principal's bytes at an exact Walgit
 * commit. It asserts observation, never authority: it is what lets a contributor packet be
 * bound to a sha so a later force-push cannot silently replace what was published, and it
 * can never stand in for the owner staging event that vouches for a packet.
 */
export function appendContributorObservationEvent({
  runtimeRoot,
  slug,
  principal,
  walgitSha,
  packetSha256,
  sourceCorpusSha256,
  now = () => new Date(),
}) {
  if (typeof principal !== "string" || !principal.trim() || RESERVED_OBSERVATION_PRINCIPALS.has(principal)) {
    throw new Error(`contributor observation requires a contributor principal, not ${String(principal)}`);
  }
  if (!SHA1.test(walgitSha ?? "")) {
    throw new Error("contributor observation requires a full lowercase Git commit SHA");
  }
  if (!SHA256.test(packetSha256 ?? "") || !SHA256.test(sourceCorpusSha256 ?? "")) {
    throw new Error("contributor observation requires packet and source SHA-256 digests");
  }
  const identity = {
    kind: "walgit/contributor-packet-observed",
    packet_sha256: packetSha256,
    presentation_id: slug,
    principal,
    source_corpus_sha256: sourceCorpusSha256,
    walgit_sha: walgitSha,
  };
  const eventId = sha256(canonicalJson(identity));
  const result = appendBookOpsEvent({
    eventId,
    payload: {schema_version: 1, ...identity},
    payloadType: "walgit-contributor-packet-observed",
    recordedAt: now().toISOString(),
    runtimeRoot,
    slug,
  });
  return {eventId, status: result.status === "appended" ? "appended" : "existing"};
}

function blockerDirectory(runtimeRoot) {
  return join(resolve(runtimeRoot), "blockers");
}

function blockerRecords(runtimeRoot) {
  const directory = blockerDirectory(runtimeRoot);
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => readJson(join(directory, name), `BookOps blocker ${name}`));
}

export function listActiveWalgitBlockers(runtimeRoot, slug) {
  const resolved = new Set(listBookOpsEvents(runtimeRoot, slug)
    .filter((event) => event.payload_type === "blocker-resolved" && typeof event.payload?.blocker_id === "string")
    .map((event) => event.payload.blocker_id));
  return blockerRecords(runtimeRoot)
    .filter((blocker) => blocker.presentation_id === slug && !resolved.has(blocker.blocker_id));
}

export function recordGateRefusal({
  runtimeRoot,
  slug,
  sha,
  packetSha256,
  gate,
  errors,
  now = () => new Date(),
}) {
  validateSlug(slug);
  if (!SHA1.test(sha)) throw new Error("refusal requires a full lowercase Git commit SHA");
  if (!SHA256.test(packetSha256)) throw new Error("refusal requires a packet SHA-256 digest");
  if (typeof gate !== "string" || !gate.trim() || !Array.isArray(errors) || errors.length === 0
    || !errors.every((error) => typeof error === "string" && error.length > 0)) {
    throw new Error("refusal requires a named gate and exact non-empty errors");
  }
  const evidence = {
    errors: [...errors],
    gate,
    kind: "walgit/gate-refusal",
    packet_sha256: packetSha256,
    presentation_id: slug,
    schema_version: 1,
    walgit_sha: sha,
  };
  const eventId = sha256(canonicalJson(evidence));
  const event = appendBookOpsEvent({
    eventId,
    payload: evidence,
    payloadType: "walgit-gate-refused",
    recordedAt: now().toISOString(),
    runtimeRoot,
    slug,
  });
  const safeGate = gate.replace(/[^a-z0-9.-]+/giu, "-").toLowerCase();
  const blockerId = `blk-walgit-${slug}-${safeGate}-${eventId.slice(0, 16)}`;
  const blocker = {
    blocker_id: blockerId,
    created_at: event.record.recorded_at,
    kind: "blocker",
    lease_retained: false,
    presentation_id: slug,
    reason: errors.join("\n"),
    resolver_class: /review|decoder|welcome/iu.test(`${gate} ${errors.join(" ")}`) ? "human-review" : "editorial-work",
    resource_id: `book:${slug}`,
    schema_version: 1,
    unblock_evidence_sha256: sha256(canonicalJson({
      blocker_id: blockerId,
      requirement: "a later canonical observation must prove advancement beyond the refused gate",
    })),
  };
  const blockerStatus = exactCreate(join(blockerDirectory(runtimeRoot), `${blockerId}.json`), blocker);
  return {
    blockerId,
    eventId,
    status: event.status === "existing" && blockerStatus === "existing" ? "existing" : "recorded",
  };
}

function workspaceFingerprint(packetRoot) {
  const files = HANDOFF_BOUND_PATHS
    .filter((path) => existsSync(join(packetRoot, path)))
    .sort((left, right) => left < right ? -1 : left > right ? 1 : 0)
    .map((path) => {
      const bytes = readFileSync(join(packetRoot, path));
      return {
        bytes: bytes.byteLength,
        path,
        sha256: sha256(bytes),
        type: "file",
      };
    });
  return sha256(canonicalJson(files));
}

function observationIds(runtimeRoot, slug) {
  const root = join(resolve(runtimeRoot), "observations", slug);
  if (!existsSync(root)) return new Set();
  const ids = new Set();
  const walk = (directory) => {
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && entry.name.endsWith(".json")) {
        const record = readJson(path, `BookOps observation ${entry.name}`);
        if (typeof record.observation_id === "string") ids.add(record.observation_id);
      }
    }
  };
  walk(root);
  return ids;
}

/**
 * A release halted between first upload and activation is an explicit
 * incident: nothing further is recorded, the Worker lock stays held, and this
 * blocker names the exact resume command. Idempotent for identical evidence.
 */
/**
 * Records that a published book was registered as a Walgit preservation
 * record. Content-addressed and idempotent for identical evidence; the scope
 * genesis for a book that has none.
 */
export function recordPreservationRegistration({
  runtimeRoot,
  slug,
  walgitSha,
  preservationRecordSha256,
  liveSnapshotSha256,
  reconciles,
  now = () => new Date(),
}) {
  validateSlug(slug);
  if (!SHA1.test(walgitSha)) throw new Error("preservation registration requires a full lowercase Git commit SHA");
  if (!SHA256.test(preservationRecordSha256) || !SHA256.test(liveSnapshotSha256)) {
    throw new Error("preservation registration requires the record and live-snapshot SHA-256 digests");
  }
  if (typeof reconciles !== "boolean") throw new Error("preservation registration requires a boolean reconciles verdict");
  const payload = {
    id: slug,
    kind: "walgit/preservation-registered",
    live_snapshot_current_sha256: liveSnapshotSha256,
    preservation_record_sha256: preservationRecordSha256,
    reconciles,
    schema_version: 1,
    walgit_sha: walgitSha,
  };
  const eventId = sha256(canonicalJson(payload));
  const event = appendBookOpsEvent({
    eventId,
    payload,
    payloadType: "walgit-preservation-registered",
    recordedAt: now().toISOString(),
    runtimeRoot,
    slug,
  });
  return {eventId, status: event.status};
}

/**
 * Registers a preservation commit whose tree was captured from the served
 * storage objects themselves, so the record binds the bytes readers receive.
 */
export function recordServedCaptureRegistration({
  runtimeRoot,
  slug,
  walgitSha,
  preservationRecordSha256,
  prefix,
  pointerSha256,
  now = () => new Date(),
}) {
  validateSlug(slug);
  if (!SHA1.test(walgitSha)) throw new Error("preservation registration requires a full lowercase Git commit SHA");
  if (!SHA256.test(preservationRecordSha256)) throw new Error("preservation registration requires the record SHA-256 digest");
  if (typeof prefix !== "string" || !prefix) throw new Error("served capture registration requires the served prefix");
  if (!SHA256.test(pointerSha256)) throw new Error("served capture registration requires the pointer SHA-256 digest");
  const payload = {
    id: slug,
    kind: "walgit/preservation-registered",
    preservation_record_sha256: preservationRecordSha256,
    schema_version: 1,
    source: {kind: "published-storage", prefix, pointer_sha256: pointerSha256},
    walgit_sha: walgitSha,
  };
  const eventId = sha256(canonicalJson(payload));
  const event = appendBookOpsEvent({
    eventId,
    payload,
    payloadType: "walgit-preservation-registered",
    recordedAt: now().toISOString(),
    runtimeRoot,
    slug,
  });
  return {eventId, status: event.status};
}

export function recordReleaseIncident({
  runtimeRoot,
  slug,
  releaseId,
  phase,
  error,
  resumeCommand,
  now = () => new Date(),
}) {
  validateSlug(slug);
  if (!SLUG.test(releaseId)) throw new Error("release incident requires a valid release id");
  if (typeof phase !== "string" || !phase.trim() || typeof error !== "string" || !error.trim()
    || typeof resumeCommand !== "string" || !resumeCommand.trim()) {
    throw new Error("release incident requires a phase, an exact error, and the resume command");
  }
  const evidence = {
    error,
    kind: "release/incident",
    phase,
    presentation_id: slug,
    release_id: releaseId,
    resume_command: resumeCommand,
    schema_version: 1,
  };
  const eventId = sha256(canonicalJson(evidence));
  const event = appendBookOpsEvent({
    eventId,
    payload: evidence,
    payloadType: "release-incident",
    recordedAt: now().toISOString(),
    runtimeRoot,
    slug,
  });
  const blockerId = `blk-release-incident-${releaseId}-${eventId.slice(0, 16)}`;
  const blocker = {
    blocker_id: blockerId,
    created_at: event.record.recorded_at,
    kind: "blocker",
    lease_retained: false,
    presentation_id: slug,
    reason: `release ${releaseId} halted after ${phase}: ${error}`,
    resolver_class: "release-operator",
    resource_id: `release:${releaseId}`,
    schema_version: 1,
    unblock_evidence_sha256: sha256(canonicalJson({
      blocker_id: blockerId,
      requirement: "a release closure record for this release id",
    })),
  };
  exactCreate(join(blockerDirectory(runtimeRoot), `${blockerId}.json`), blocker);
  return {blockerId, eventId, status: event.status};
}

export function assertOperatorAuthority({
  runtimeRoot,
  packetRoot,
  rightsRoot,
  slug,
  packetSha256,
  expectedMilestone,
}) {
  assertOperatorPacketOwnerEvidence({
    packetRoot,
    packetSha256,
    rightsRoot,
    runtimeRoot,
    slug,
  });
  const packet = realpathSync(resolve(packetRoot));
  const events = listBookOpsEvents(runtimeRoot, slug);
  const staging = events.find((event) =>
    event.payload_type === "walgit-operator-packet-staged"
    && event.payload?.principal === "me"
    && event.payload?.presentation_id === slug
    && event.payload?.packet_sha256 === packetSha256);

  const handoff = readJson(join(packet, "book-build", "handoff.json"), "operator handoff");
  if (
    handoff.schema_version !== 2
    || handoff.kind !== "handoff"
    || handoff.presentation_id !== slug
    || handoff.milestone !== expectedMilestone
    || handoff.artifact_fingerprint !== workspaceFingerprint(packet)
  ) {
    throw new Error("operator handoff identity, milestone, or artifact fingerprint is stale");
  }
  if (!Array.isArray(handoff.blockers) || handoff.blockers.length > 0) {
    throw new Error("operator handoff contains active blockers");
  }
  const storedObservations = observationIds(runtimeRoot, slug);
  for (const id of handoff.gate_observations ?? []) {
    if (!storedObservations.has(id)) throw new Error(`handoff references an unstored observation: ${id}`);
  }
  const byId = new Map(events.map((event) => [event.event_id, event]));
  const boundObservations = new Set(handoff.gate_observations ?? []);
  for (const id of handoff.acceptance_event_ids ?? []) {
    const event = byId.get(id);
    if (
      event?.payload_type !== "gate-accepted"
      || event.payload?.presentation_id !== slug
      || event.payload?.milestone !== expectedMilestone
      || !boundObservations.has(event.payload?.observation_id)
    ) {
      throw new Error(`handoff acceptance event is missing or mismatched: ${id}`);
    }
  }
  if ((handoff.acceptance_event_ids ?? []).length === 0) {
    throw new Error("operator handoff requires at least one acceptance event");
  }
  const active = listActiveWalgitBlockers(runtimeRoot, slug);
  if (active.length > 0) throw new Error(`operator presentation has active blockers: ${active.map((entry) => entry.blocker_id).join(", ")}`);
  return {stagingEventId: staging.event_id, status: "verified"};
}

export function assertOperatorPacketOwnerEvidence({
  runtimeRoot,
  packetRoot,
  rightsRoot,
  slug,
  packetSha256,
}) {
  const packet = realpathSync(resolve(packetRoot));
  const packetGrants = validateGrantMirror({
    document: readJson(join(packet, "rights", "grants.json"), "packet rights grants"),
    slug,
  });
  const ownerGrants = validateGrantMirror({
    document: readJson(join(resolve(rightsRoot), `${slug}.json`), "owner rights grants"),
    slug,
  });
  if (canonicalJson(packetGrants) !== canonicalJson(ownerGrants)) {
    throw new Error("owner grant mirror differs from the private registry");
  }
  for (const grant of packetGrants.grants.filter((entry) => entry.status === "approved")) {
    const owner = ownerGrants.grants.find((entry) =>
      entry.source_candidate_id === grant.source_candidate_id && entry.scope === grant.scope);
    validateOwnerGrantBinding({ownerRecord: owner, packetGrant: grant});
  }

  const events = listBookOpsEvents(runtimeRoot, slug);
  const staging = events.find((event) =>
    event.payload_type === "walgit-operator-packet-staged"
    && event.payload?.principal === "me"
    && event.payload?.presentation_id === slug
    && event.payload?.packet_sha256 === packetSha256);
  if (!staging) throw new Error("operator packet has no matching me staging event");
  return {stagingEventId: staging.event_id, status: "verified"};
}
