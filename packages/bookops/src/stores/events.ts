// Global hash-chained event store. Every scope owns one linear chain;
// events carry the exact predecessor id and predecessor content hash. Forks,
// gaps, cross-scope predecessors, duplicate ids, edited predecessors, and
// filename/hash mismatches are rejected on append and on verification.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { exclusiveCreateRecord, readValidatedRecord } from "../filesystem/durable-fs.ts";
import { canonicalJson, sha256Hex } from "../evidence/fingerprint.ts";
import { contractViolation } from "../domain/errors.ts";
import { EVENT } from "../domain/contracts.ts";
import { assertScopeId, runtimeChildSafe } from "./scope.ts";

export interface EventRecord {
  schema_version: 1;
  kind: "event";
  event_id: string;
  scope_id: string;
  predecessor_id: string | null;
  predecessor_sha256: string | null;
  payload_type: string;
  payload: Record<string, unknown>;
  recorded_at: string;
}

function scopeDirectory(runtimeRoot: string, scope: string): string {
  assertScopeId(scope, "scope id");
  const [family, id] = scope.split("/");
  return join(runtimeChildSafe(runtimeRoot, "events", family), id!);
}

function eventFileName(event: EventRecord, contentHash: string): string {
  return `${event.event_id}--${contentHash}.json`;
}

export function eventContentHash(event: EventRecord): string {
  return sha256Hex(canonicalJson(event));
}

function readEvent(path: string): EventRecord {
  return readValidatedRecord<EventRecord>(path, EVENT);
}

function listScopeEventFiles(runtimeRoot: string, scope: string): {name: string; path: string}[] {
  const directory = scopeDirectory(runtimeRoot, scope);
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
    .map((name) => ({name, path: join(directory, name)}));
}

function locateEvent(runtimeRoot: string, eventId: string, scopes: string[]): {scope: string; contentHash: string} | null {
  for (const scope of scopes) {
    for (const {name, path} of listScopeEventFiles(runtimeRoot, scope)) {
      if (name.startsWith(`${eventId}--`)) {
        return {scope, contentHash: name.slice(eventId.length + 2, -5)};
      }
    }
  }
  return null;
}

function knownScopes(runtimeRoot: string): string[] {
  const eventsRoot = join(runtimeRoot, "events");
  if (!existsSync(eventsRoot)) return [];
  const scopes: string[] = [];
  for (const family of readdirSync(eventsRoot)) {
    const familyDirectory = join(eventsRoot, family);
    if (!existsSync(familyDirectory)) continue;
    for (const id of readdirSync(familyDirectory)) {
      scopes.push(`${family}/${id}`);
    }
  }
  return scopes;
}

export function appendEvent(runtimeRoot: string, event: Omit<EventRecord, "kind" | "schema_version"> & {kind?: "event"; schema_version?: 1}): EventRecord {
  const record: EventRecord = {
    schema_version: 1,
    kind: "event",
    event_id: event.event_id,
    scope_id: event.scope_id,
    predecessor_id: event.predecessor_id,
    predecessor_sha256: event.predecessor_sha256,
    payload_type: event.payload_type,
    payload: event.payload,
    recorded_at: event.recorded_at,
  };
  const directory = scopeDirectory(runtimeRoot, record.scope_id);
  const existing = listScopeEventFiles(runtimeRoot, record.scope_id);
  const known = knownScopes(runtimeRoot);

  // Duplicate id anywhere.
  if (locateEvent(runtimeRoot, record.event_id, known) !== null) {
    throw contractViolation(`duplicate event id ${record.event_id}`);
  }

  if (record.predecessor_id === null) {
    if (existing.length > 0) {
      throw contractViolation(`genesis event requires an empty scope (${record.scope_id})`);
    }
    if (record.predecessor_sha256 !== null) {
      throw contractViolation("genesis event must carry a null predecessor hash");
    }
  } else {
    const local = locateEvent(runtimeRoot, record.predecessor_id, [record.scope_id]);
    if (local !== null) {
      if (local.contentHash !== record.predecessor_sha256) {
        throw contractViolation(`predecessor hash drift for ${record.predecessor_id}`);
      }
    } else {
      const foreign = locateEvent(runtimeRoot, record.predecessor_id, known);
      if (foreign !== null && foreign.scope !== record.scope_id) {
        throw contractViolation(`cross-scope predecessor ${record.predecessor_id} belongs to ${foreign.scope}`);
      }
      throw contractViolation(`predecessor gap: ${record.predecessor_id} does not exist in ${record.scope_id}`);
    }
    // Fork detection: no other event may already claim this predecessor.
    for (const {path} of existing) {
      const candidate = readEvent(path);
      if (candidate.predecessor_id === record.predecessor_id) {
        throw contractViolation(`fork: ${record.predecessor_id} already has a successor`);
      }
    }
  }

  const contentHash = eventContentHash(record);
  exclusiveCreateRecord(join(directory, eventFileName(record, contentHash)), record);
  return record;
}

export interface ChainProblem {
  file: string;
  detail: string;
}

export function verifyChain(runtimeRoot: string, scope: string): {head: EventRecord | null; problems: ChainProblem[]} {
  const problems: ChainProblem[] = [];
  const events = listScopeEventFiles(runtimeRoot, scope);
  const byId = new Map<string, {event: EventRecord; contentHash: string; name: string}>();
  events.forEach(({name, path}, index) => {
    const parts = name.replace(/\.json$/, "").split("--");
    if (parts.length !== 2 || parts[0]!.length !== 64 || parts[1]!.length !== 64) {
      problems.push({file: name, detail: "filename must be <event-id>--<content-hash>"});
      return;
    }
    const [eventId, contentHash] = parts as [string, string];
    let event: EventRecord;
    try {
      event = readEvent(path);
    } catch (error) {
      problems.push({file: name, detail: `invalid event record: ${(error as Error).message.split("\n")[0]}`});
      return;
    }
    if (event.event_id !== eventId) {
      problems.push({file: name, detail: "filename event id does not match the record"});
      return;
    }
    if (eventContentHash(event) !== contentHash) {
      problems.push({file: name, detail: "content hash mismatch: the record was edited after append"});
      return;
    }
    if (byId.has(event.event_id)) {
      problems.push({file: name, detail: `duplicate event id ${event.event_id}`});
      return;
    }
    byId.set(event.event_id, {event, contentHash, name});
    void index;
  });
  if (problems.length > 0) return {head: null, problems};

  // Walk from genesis; detect gaps, forks, and multiple roots.
  const roots = [...byId.values()].filter(({event}) => event.predecessor_id === null);
  if (roots.length > 1) problems.push({file: "", detail: `multiple genesis events (${roots.length})`});
  if (byId.size > 0 && roots.length === 0) problems.push({file: "", detail: "no genesis event: the chain has a gap at the root"});
  const claimed = new Map<string, string>();
  for (const {event, name} of byId.values()) {
    if (event.predecessor_id === null) continue;
    const predecessor = byId.get(event.predecessor_id);
    if (!predecessor) {
      problems.push({file: name, detail: `predecessor gap: ${event.predecessor_id} is missing`});
      continue;
    }
    if (event.predecessor_sha256 !== predecessor.contentHash) {
      problems.push({file: name, detail: `predecessor hash drift for ${event.predecessor_id}`});
    }
    const previousClaim = claimed.get(event.predecessor_id);
    if (previousClaim) {
      problems.push({file: name, detail: `fork: ${event.predecessor_id} claimed by ${previousClaim} and ${event.event_id}`});
    } else {
      claimed.set(event.predecessor_id, event.event_id);
    }
  }
  let head: EventRecord | null = null;
  if (problems.length === 0 && byId.size > 0) {
    const headId = [...byId.keys()].find((id) => !claimed.has(id));
    head = headId ? byId.get(headId)!.event : null;
    if (byId.size > 1 && head === null) {
      problems.push({file: "", detail: "cycle detected: every event is claimed as a predecessor"});
    }
  }
  return {head, problems};
}

export function listScopeEvents(runtimeRoot: string, scope: string): EventRecord[] {
  const chain = verifyChain(runtimeRoot, scope);
  if (chain.problems.length > 0) {
    throw contractViolation(`cannot read an unhealthy event chain: ${chain.problems[0]!.detail}`);
  }
  if (chain.head === null) return [];

  const byId = new Map(
    listScopeEventFiles(runtimeRoot, scope).map(({path}) => {
      const event = readEvent(path);
      return [event.event_id, event] as const;
    }),
  );
  const ordered: EventRecord[] = [];
  let current: EventRecord | undefined = chain.head;
  while (current !== undefined) {
    ordered.unshift(current);
    current = current.predecessor_id === null ? undefined : byId.get(current.predecessor_id);
  }
  return ordered;
}
