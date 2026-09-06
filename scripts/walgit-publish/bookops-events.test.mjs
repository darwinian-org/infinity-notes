import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import {tmpdir} from "node:os";
import {dirname, join} from "node:path";
import test from "node:test";

import {
  appendBookOpsEvent,
  appendContributorObservationEvent,
  appendOperatorStagingEvent,
  assertOperatorAuthority,
  listActiveWalgitBlockers,
  listBookOpsEvents,
  recordGateRefusal,
  recordPreservationRegistration,
  recordServedCaptureRegistration,
  recordReleaseIncident,
} from "./bookops-events.mjs";

function writeJson(path, value) {
  mkdirSync(dirname(path), {recursive: true});
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
}

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

function fixture() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "walgit-bookops-events-")));
  return {
    packetRoot: join(root, "packet"),
    rightsRoot: join(root, "rights-grants"),
    root,
    runtimeRoot: join(root, "bookops"),
    sha: "a".repeat(40),
    slug: "book-x",
  };
}

test("recordGateRefusal appends one content-addressed event and one named blocker idempotently", () => {
  const f = fixture();
  try {
    const input = {
      errors: ["coverage-ledger.json: unit-1 review_status must be independently_reviewed"],
      gate: "gap-accepted",
      now: () => new Date("2026-08-31T08:00:00.000Z"),
      packetSha256: "b".repeat(64),
      runtimeRoot: f.runtimeRoot,
      sha: f.sha,
      slug: f.slug,
    };
    const first = recordGateRefusal(input);
    const second = recordGateRefusal(input);
    assert.equal(first.status, "recorded");
    assert.equal(second.status, "existing");
    assert.equal(first.eventId, second.eventId);
    assert.equal(first.blockerId, second.blockerId);
    const events = listBookOpsEvents(f.runtimeRoot, f.slug);
    assert.equal(events.length, 1);
    assert.deepEqual(events[0].payload.errors, input.errors);
    const blockers = listActiveWalgitBlockers(f.runtimeRoot, f.slug);
    assert.equal(blockers.length, 1);
    assert.equal(blockers[0].reason, input.errors[0]);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("a refusal extends a healthy predecessor chain without a fork", () => {
  const f = fixture();
  try {
    const stage = appendOperatorStagingEvent({
      now: () => new Date("2026-08-31T08:00:00.000Z"),
      packetSha256: "b".repeat(64),
      principal: "me",
      runtimeRoot: f.runtimeRoot,
      slug: f.slug,
      sourceCorpusSha256: "c".repeat(64),
    });
    const refusal = recordGateRefusal({
      errors: ["exact named failure"],
      gate: "decoder-accepted",
      now: () => new Date("2026-08-31T08:01:00.000Z"),
      packetSha256: "b".repeat(64),
      runtimeRoot: f.runtimeRoot,
      sha: f.sha,
      slug: f.slug,
    });
    const events = listBookOpsEvents(f.runtimeRoot, f.slug);
    assert.equal(events.length, 2);
    assert.equal(events[1].event_id, refusal.eventId);
    assert.equal(events[1].predecessor_id, stage.eventId);
    assert.equal(events[1].predecessor_sha256, hash(canonicalJson(events[0])));
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("resolved refusal blockers leave the active projection", () => {
  const f = fixture();
  try {
    const refusal = recordGateRefusal({
      errors: ["exact named failure"],
      gate: "gap-accepted",
      now: () => new Date("2026-08-31T08:00:00.000Z"),
      packetSha256: "b".repeat(64),
      runtimeRoot: f.runtimeRoot,
      sha: f.sha,
      slug: f.slug,
    });
    appendBookOpsEvent({
      eventId: "d".repeat(64),
      payload: {blocker_id: refusal.blockerId, evidence_sha256: "e".repeat(64)},
      payloadType: "blocker-resolved",
      recordedAt: "2026-08-31T08:02:00.000Z",
      runtimeRoot: f.runtimeRoot,
      slug: f.slug,
    });
    assert.deepEqual(listActiveWalgitBlockers(f.runtimeRoot, f.slug), []);
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("assertOperatorAuthority binds owner rights, me staging, handoff observations, and acceptance events", () => {
  const f = fixture();
  try {
    const build = join(f.packetRoot, "book-build");
    const bound = [
      "book-config.json",
      "book-profile.json",
      "claim-ledger.json",
      "coverage-ledger.json",
      "source-manifest.json",
      "source-unit-map.json",
      "thread-skeleton.json",
      "visual-inventory.json",
    ];
    for (const name of bound) writeJson(join(build, name), {name});
    const fingerprintFiles = bound.map((name) => {
      const bytes = readFileSync(join(build, name));
      return {
        bytes: bytes.byteLength,
        path: `book-build/${name}`,
        sha256: hash(bytes),
        type: "file",
      };
    });
    const fingerprint = hash(canonicalJson(fingerprintFiles));
    const observationId = "1".repeat(64);
    writeJson(join(f.runtimeRoot, "observations", f.slug, "release-eligible", `${observationId}.json`), {
      observation_id: observationId,
      presentation_id: f.slug,
      proven_milestone: "release-eligible",
    });
    const acceptance = appendBookOpsEvent({
      eventId: "2".repeat(64),
      payload: {
        milestone: "release-eligible",
        observation_id: observationId,
        presentation_id: f.slug,
      },
      payloadType: "gate-accepted",
      recordedAt: "2026-08-31T08:00:00.000Z",
      runtimeRoot: f.runtimeRoot,
      slug: f.slug,
    });
    const packetSha256 = "3".repeat(64);
    appendOperatorStagingEvent({
      now: () => new Date("2026-08-31T08:01:00.000Z"),
      packetSha256,
      principal: "me",
      runtimeRoot: f.runtimeRoot,
      slug: f.slug,
      sourceCorpusSha256: "4".repeat(64),
    });
    writeJson(join(build, "handoff.json"), {
      acceptance_event_ids: [acceptance.eventId],
      artifact_fingerprint: fingerprint,
      blockers: [],
      gate_observations: [observationId],
      kind: "handoff",
      milestone: "release-eligible",
      presentation_id: f.slug,
      schema_version: 2,
    });
    const grants = {
      book_id: f.slug,
      grants: [{
        basis: "Owner-approved synthetic processing.",
        grant_id: "grant-private",
        granted_at: "2026-08-31T00:00:00.000Z",
        scope: "private_processing",
        source_candidate_id: "source-v1",
        status: "approved",
      }],
      kind: "rights/grants",
      schema_version: 1,
    };
    writeJson(join(f.packetRoot, "rights", "grants.json"), grants);
    writeJson(join(f.rightsRoot, `${f.slug}.json`), grants);
    assert.doesNotThrow(() => assertOperatorAuthority({
      expectedMilestone: "release-eligible",
      packetRoot: f.packetRoot,
      packetSha256,
      rightsRoot: f.rightsRoot,
      runtimeRoot: f.runtimeRoot,
      slug: f.slug,
    }));
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});

test("recordReleaseIncident writes an event and an active blocker naming the resume command, idempotently", () => {
  const f = fixture();
  const input = {
    runtimeRoot: f.runtimeRoot,
    slug: f.slug,
    releaseId: "i999-x-r1",
    phase: "apply",
    error: "upload interrupted after 3 of 9 objects",
    resumeCommand: "release-runner resume --release i999-x-r1 --dossier d.json",
  };
  const first = recordReleaseIncident(input);
  const second = recordReleaseIncident(input);
  assert.equal(second.blockerId, first.blockerId);
  assert.equal(second.eventId, first.eventId);
  const blockers = listActiveWalgitBlockers(f.runtimeRoot, f.slug);
  assert.equal(blockers.length, 1);
  assert.equal(blockers[0].blocker_id, first.blockerId);
  assert.equal(blockers[0].resource_id, "release:i999-x-r1");
  assert.match(blockers[0].reason, /i999-x-r1.*apply.*upload interrupted/u);
  const events = listBookOpsEvents(f.runtimeRoot, f.slug);
  const incident = events.find((event) => event.payload_type === "release-incident");
  assert.ok(incident);
  assert.equal(incident.payload.resume_command, input.resumeCommand);
  assert.equal(incident.payload.release_id, "i999-x-r1");
  assert.throws(() => recordReleaseIncident({...input, error: "  "}), /exact error/u);
});

test("recordPreservationRegistration writes a content-addressed event, genesis for a fresh scope, idempotently", () => {
  const f = fixture();
  const input = {
    runtimeRoot: f.runtimeRoot,
    slug: f.slug,
    walgitSha: "a".repeat(40),
    preservationRecordSha256: "b".repeat(64),
    liveSnapshotSha256: "c".repeat(64),
    reconciles: true,
  };
  const first = recordPreservationRegistration(input);
  const second = recordPreservationRegistration(input);
  assert.equal(second.eventId, first.eventId);
  assert.equal(second.status, "existing");
  assert.match(first.eventId, /^[a-f0-9]{64}$/u);
  const events = listBookOpsEvents(f.runtimeRoot, f.slug);
  const event = events.find((e) => e.payload_type === "walgit-preservation-registered");
  assert.ok(event);
  assert.equal(event.predecessor_id, null);
  assert.equal(event.payload.kind, "walgit/preservation-registered");
  assert.equal(event.payload.id, f.slug);
  assert.equal(event.payload.walgit_sha, "a".repeat(40));
  assert.equal(event.payload.reconciles, true);
  // The verdict is part of the content-addressed identity, so a different
  // verdict is a distinct registration, never a silent overwrite.
  const drifted = recordPreservationRegistration({...input, reconciles: false});
  assert.notEqual(drifted.eventId, first.eventId);
});

test("recordPreservationRegistration chains onto an existing scope genesis", () => {
  const f = fixture();
  appendBookOpsEvent({
    runtimeRoot: f.runtimeRoot, slug: f.slug, eventId: "d".repeat(64),
    payloadType: "baseline-adopted", payload: {presentation_id: f.slug}, recordedAt: "2026-08-17T00:00:00.000Z",
  });
  const result = recordPreservationRegistration({
    runtimeRoot: f.runtimeRoot, slug: f.slug, walgitSha: "a".repeat(40),
    preservationRecordSha256: "b".repeat(64), liveSnapshotSha256: "c".repeat(64), reconciles: false,
  });
  const events = listBookOpsEvents(f.runtimeRoot, f.slug);
  const event = events.find((e) => e.event_id === result.eventId);
  assert.equal(event.predecessor_id, "d".repeat(64));
});

test("recordServedCaptureRegistration registers a storage-sourced preservation commit under the same event type", () => {
  const f = fixture();
  const input = {
    runtimeRoot: f.runtimeRoot,
    slug: f.slug,
    walgitSha: "a".repeat(40),
    preservationRecordSha256: "b".repeat(64),
    prefix: "infinity-notes/books/" + f.slug,
    pointerSha256: "c".repeat(64),
  };
  const first = recordServedCaptureRegistration(input);
  assert.equal(recordServedCaptureRegistration(input).eventId, first.eventId);
  const event = listBookOpsEvents(f.runtimeRoot, f.slug).find((e) => e.payload_type === "walgit-preservation-registered");
  assert.equal(event.payload.kind, "walgit/preservation-registered");
  assert.equal(event.payload.walgit_sha, "a".repeat(40));
  assert.equal(event.payload.preservation_record_sha256, "b".repeat(64));
  assert.deepEqual(event.payload.source, {kind: "published-storage", prefix: input.prefix, pointer_sha256: "c".repeat(64)});
  assert.throws(() => recordServedCaptureRegistration({...input, pointerSha256: "nope"}), /pointer/u);
});

test("a contributor packet is observed, never vouched for, and the record binds the principal to the exact sha", () => {
  const f = fixture();
  try {
    const observed = appendContributorObservationEvent({
      now: () => new Date("2026-09-06T08:00:00.000Z"),
      packetSha256: "d".repeat(64),
      principal: "jane",
      runtimeRoot: f.runtimeRoot,
      slug: f.slug,
      sourceCorpusSha256: "e".repeat(64),
      walgitSha: f.sha,
    });
    assert.equal(observed.status, "appended");

    // Content-addressed and idempotent: re-fetching the same packet at the same sha
    // observes the same fact, and must not fork the book's chain.
    const again = appendContributorObservationEvent({
      now: () => new Date("2026-09-06T09:00:00.000Z"),
      packetSha256: "d".repeat(64),
      principal: "jane",
      runtimeRoot: f.runtimeRoot,
      slug: f.slug,
      sourceCorpusSha256: "e".repeat(64),
      walgitSha: f.sha,
    });
    assert.equal(again.status, "existing");
    assert.equal(again.eventId, observed.eventId);

    const events = listBookOpsEvents(f.runtimeRoot, f.slug)
      .filter((event) => event.payload_type === "walgit-contributor-packet-observed");
    assert.equal(events.length, 1);
    assert.equal(events[0].payload.principal, "jane");
    assert.equal(events[0].payload.walgit_sha, f.sha);

    // The owner's principals are not contributors. An observation under `me` would let a
    // contributor's bytes borrow the owner's authority, which is the whole point of the
    // separation.
    for (const principal of ["me", "edge-hop"]) {
      assert.throws(
        () => appendContributorObservationEvent({
          packetSha256: "d".repeat(64),
          principal,
          runtimeRoot: f.runtimeRoot,
          slug: f.slug,
          sourceCorpusSha256: "e".repeat(64),
          walgitSha: f.sha,
        }),
        /contributor observation/i,
      );
    }

    // An observation is not a staging event: it must never satisfy owner evidence.
    assert.throws(
      () => assertOperatorPacketOwnerEvidence({
        packetRoot: f.packetRoot,
        packetSha256: "d".repeat(64),
        rightsRoot: f.rightsRoot,
        runtimeRoot: f.runtimeRoot,
        slug: f.slug,
      }),
      /./,
    );
  } finally {
    rmSync(f.root, {recursive: true, force: true});
  }
});
