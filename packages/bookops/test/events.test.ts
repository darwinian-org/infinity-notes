import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendEvent, eventContentHash, verifyChain, type EventRecord } from "../src/stores/events.ts";

const NOW = "2026-08-17T00:00:00.000Z";
const id = (seed: string) => seed.padEnd(64, "0").slice(0, 64);

function tempRoot(): string {
  return mkdtempSync(join(tmpdir(), "bookops-events-"));
}

function event(overrides: Partial<EventRecord> & {event_id: string; scope_id: string}): Omit<EventRecord, "kind" | "schema_version"> {
  return {
    event_id: overrides.event_id,
    scope_id: overrides.scope_id,
    predecessor_id: overrides.predecessor_id ?? null,
    predecessor_sha256: overrides.predecessor_sha256 ?? null,
    payload_type: overrides.payload_type ?? "test-event",
    payload: overrides.payload ?? {},
    recorded_at: overrides.recorded_at ?? NOW,
  };
}

describe("event chains", () => {
  it("appends a genesis event and chains successors with exact predecessor hashes", () => {
    const root = tempRoot();
    try {
      const first = appendEvent(root, event({event_id: id("aa"), scope_id: "presentations/book-x"}));
      const firstHash = eventContentHash(first);
      const second = appendEvent(root, event({
        event_id: id("bb"), scope_id: "presentations/book-x",
        predecessor_id: id("aa"), predecessor_sha256: firstHash,
      }));
      expect(second.predecessor_id).toBe(id("aa"));
      const verification = verifyChain(root, "presentations/book-x");
      expect(verification.problems).toEqual([]);
      expect(verification.head?.event_id).toBe(id("bb"));
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("rejects forks, gaps, cross-scope predecessors, and duplicate ids", () => {
    const root = tempRoot();
    try {
      const scope = "presentations/book-x";
      const first = appendEvent(root, event({event_id: id("aa"), scope_id: scope}));
      const firstHash = eventContentHash(first);
      appendEvent(root, event({
        event_id: id("bb"), scope_id: scope, predecessor_id: id("aa"), predecessor_sha256: firstHash,
      }));
      // Fork: two events claiming the same predecessor.
      expect(() => appendEvent(root, event({
        event_id: id("cc"), scope_id: scope, predecessor_id: id("aa"), predecessor_sha256: firstHash,
      }))).toThrow(/fork/);
      // Gap: unknown predecessor.
      expect(() => appendEvent(root, event({
        event_id: id("dd"), scope_id: scope, predecessor_id: id("zz"), predecessor_sha256: firstHash,
      }))).toThrow(/gap/);
      // Cross-scope predecessor.
      appendEvent(root, event({event_id: id("ee"), scope_id: "presentations/book-y"}));
      expect(() => appendEvent(root, event({
        event_id: id("ff"), scope_id: scope, predecessor_id: id("ee"), predecessor_sha256: null,
      }))).toThrow(/cross-scope/);
      // Duplicate id in another scope.
      expect(() => appendEvent(root, event({event_id: id("aa"), scope_id: "presentations/book-y"})))
        .toThrow(/duplicate/);
      // Genesis into a non-empty scope.
      expect(() => appendEvent(root, event({event_id: id("99"), scope_id: scope}))).toThrow(/genesis/);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("verifier rejects edited records, mismatched filenames, and duplicate ids", () => {
    const root = tempRoot();
    try {
      const scope = "presentations/book-x";
      appendEvent(root, event({event_id: id("aa"), scope_id: scope}));
      const directory = join(root, "events", "presentations", "book-x");
      const [file] = readdirSync(directory);
      const record = JSON.parse(readFileSync(join(directory, file!), "utf8"));
      // Edit the stored record: content hash no longer matches its name.
      record.payload.edited = true;
      writeFileSync(join(directory, file!), `${JSON.stringify(record, null, 2)}\n`);
      let verification = verifyChain(root, scope);
      expect(verification.problems.some(({detail}) => /content hash mismatch/.test(detail))).toBe(true);
      // Rename with a mismatched id: filename id disagrees with the record.
      record.payload.edited = undefined;
      writeFileSync(join(directory, file!), `${JSON.stringify(record, null, 2)}\n`);
      const renamed = join(directory, `${id("ff")}--${file!.split("--")[1]}`);
      writeFileSync(renamed, readFileSync(join(directory, file!)));
      verification = verifyChain(root, scope);
      expect(verification.problems.some(({detail}) => /does not match/.test(detail))).toBe(true);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});
