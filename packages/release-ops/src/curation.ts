// Closed, versioned curation contracts. Public curation is schema-validated
// reviewed tracked evidence — never an inferred side effect of private
// authoring. Every violation names the exact record and rule.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export interface CurationProblem {
  path: string;
  rule: string;
  detail: string;
}

interface BookRecord {
  schema_version: number;
  id: string;
  cluster: string;
  essence: string;
  synthesis: string;
  year: string;
  kindred: string[];
}

interface ShelvesRecord {
  schema_version: number;
  clusters: {id: string; short: string; name: string; hue: number; blurb: string}[];
  editorial_rotation: {startsOn: string; endsOn: string; bookId: string}[];
}

interface PresentationsRecord {
  schema_version: number;
  groups: {
    id: string;
    primaryBookId: string;
    editions: {label: string; bookId: string}[];
    suppressedAliases?: string[];
  }[];
}

interface CatalogRecord {
  schema_version: number;
  catalog_ids: string[];
}

const UNSAFE_ID = /[\r\n\u2028\u2029]/;
const CLOSED_KEYS = {
  book: ["schema_version", "id", "cluster", "essence", "synthesis", "year", "kindred"],
  shelves: ["schema_version", "clusters", "editorial_rotation"],
  presentations: ["schema_version", "groups"],
  catalog: ["schema_version", "catalog_ids"],
};

function rejectUnknownKeys(value: Record<string, unknown>, allowed: string[], path: string, problems: CurationProblem[]): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      problems.push({path, rule: "closed-contract", detail: `unknown key '${key}'`});
    }
  }
}

export interface CurationInventory {
  bookIds: string[];
  clusterIds: string[];
  catalogIds: string[];
  groupMemberIds: string[];
  curationRecordHashes: Record<string, string>;
  aggregateSha256: string;
}

export interface LiveCatalogDecision {
  schema_version: 1;
  book_id: string;
  decision: "curate-and-retain" | "controlled-retirement";
  decided_by: string;
  reviewed_by: string;
  decided_at: string;
  rationale: string;
}

export interface LiveCatalogProblem {
  rule: "legacy-live-unverified" | "decision-invalid" | "decision-not-applied" | "local-not-live";
  bookId: string;
  detail: string;
  remediation?: ["curate-and-retain", "controlled-retirement"];
}

const DECISION_KEYS = ["schema_version", "book_id", "decision", "decided_by", "reviewed_by", "decided_at", "rationale"];

const validLiveCatalogDecision = (decision: LiveCatalogDecision): boolean => {
  if (!decision || typeof decision !== "object" || Array.isArray(decision)
    || Object.keys(decision).some((key) => !DECISION_KEYS.includes(key))
    || Object.keys(decision).length !== DECISION_KEYS.length) return false;
  const decidedAt = Date.parse(decision.decided_at);
  return decision.schema_version === 1 &&
    /^[a-z0-9][a-z0-9-]{0,127}$/u.test(decision.book_id) &&
    (decision.decision === "curate-and-retain" || decision.decision === "controlled-retirement") &&
    decision.decided_by.trim().length > 0 &&
    decision.reviewed_by.trim().length > 0 &&
    decision.decided_by.trim() !== decision.reviewed_by.trim() &&
    !Number.isNaN(decidedAt) && decidedAt <= Date.now() &&
    decision.rationale.trim().length >= 20;
};

export function reconcileLiveCatalog(
  localIds: readonly string[],
  liveIds: readonly string[],
  decisions: readonly LiveCatalogDecision[] = [],
): {ok: boolean; problems: LiveCatalogProblem[]} {
  const local = new Set(localIds);
  const live = new Set(liveIds);
  const decisionByBook = new Map(decisions.map((decision) => [decision.book_id, decision]));
  const decisionCounts = new Map<string, number>();
  for (const decision of decisions) {
    decisionCounts.set(decision.book_id, (decisionCounts.get(decision.book_id) ?? 0) + 1);
  }
  const problems: LiveCatalogProblem[] = [];

  for (const bookId of [...live].filter((id) => !local.has(id)).sort()) {
    const decision = decisionByBook.get(bookId);
    if (!decision) {
      problems.push({rule: "legacy-live-unverified", bookId,
        detail: `live catalog id '${bookId}' has no matching reviewed local curation record`,
        remediation: ["curate-and-retain", "controlled-retirement"]});
    } else if ((decisionCounts.get(bookId) ?? 0) !== 1) {
      problems.push({rule: "decision-invalid", bookId,
        detail: `owner decision for '${bookId}' is duplicated; exactly one reviewed decision is required`});
    } else if (!validLiveCatalogDecision(decision)) {
      problems.push({rule: "decision-invalid", bookId,
        detail: `owner decision for '${bookId}' lacks independent review, timestamp, or specific rationale`});
    } else {
      problems.push({rule: "decision-not-applied", bookId,
        detail: decision.decision === "curate-and-retain"
          ? `curate-and-retain for '${bookId}' is not applied to tracked curation`
          : `controlled-retirement for '${bookId}' is not applied to the live catalog`});
    }
  }
  for (const bookId of [...local].filter((id) => !live.has(id)).sort()) {
    const decision = decisionByBook.get(bookId);
    if (decision?.decision === "controlled-retirement" && validLiveCatalogDecision(decision)) continue;
    problems.push({rule: "local-not-live", bookId,
      detail: `tracked published catalog id '${bookId}' is absent from the live catalog`});
  }
  return {ok: problems.length === 0, problems};
}

export function validateCuration(curationRoot: string): {problems: CurationProblem[]; inventory: CurationInventory | null} {
  const problems: CurationProblem[] = [];
  if (!existsSync(curationRoot)) {
    return {problems: [{path: curationRoot, rule: "presence", detail: "curation root is missing"}], inventory: null};
  }

  const read = (name: string): Record<string, unknown> | null => {
    const path = join(curationRoot, name);
    if (!existsSync(path)) {
      problems.push({path: name, rule: "presence", detail: "required curation record is missing"});
      return null;
    }
    try {
      return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    } catch (error) {
      problems.push({path: name, rule: "json", detail: (error as Error).message});
      return null;
    }
  };

  const shelves = read("shelves.json");
  const presentations = read("presentations.json");
  const catalog = read("published-catalog.json");
  if (shelves) rejectUnknownKeys(shelves, CLOSED_KEYS.shelves, "shelves.json", problems);
  if (presentations) rejectUnknownKeys(presentations, CLOSED_KEYS.presentations, "presentations.json", problems);
  if (catalog) rejectUnknownKeys(catalog, CLOSED_KEYS.catalog, "published-catalog.json", problems);

  const shelvesRecord = shelves as unknown as ShelvesRecord | null;
  const presentationsRecord = presentations as unknown as PresentationsRecord | null;
  const catalogRecord = catalog as unknown as CatalogRecord | null;

  const clusterIds = new Set<string>(shelvesRecord?.clusters?.map((cluster) => cluster.id) ?? []);
  const catalogIds = catalogRecord?.catalog_ids ?? [];
  const catalogSet = new Set(catalogIds);

  // Duplicate published catalog IDs.
  const seenCatalog = new Set<string>();
  for (const id of catalogIds) {
    if (UNSAFE_ID.test(id)) problems.push({path: "published-catalog.json", rule: "safe-strings", detail: `unsafe id '${id}'`});
    if (seenCatalog.has(id)) problems.push({path: "published-catalog.json", rule: "duplicate-ids", detail: `duplicate catalog id '${id}'`});
    seenCatalog.add(id);
  }

  // Per-book records: closed shape, unique ids, safe strings, known cluster,
  // kindred that resolves, categorized published membership.
  const booksDirectory = join(curationRoot, "books");
  const bookIds = new Set<string>();
  if (!existsSync(booksDirectory)) {
    problems.push({path: "books/", rule: "presence", detail: "per-book curation records are missing"});
  } else {
    for (const name of readdirSync(booksDirectory).sort()) {
      if (!name.endsWith(".json")) continue;
      const path = `books/${name}`;
      let record: BookRecord;
      try {
        record = JSON.parse(readFileSync(join(booksDirectory, name), "utf8")) as BookRecord;
      } catch (error) {
        problems.push({path, rule: "json", detail: (error as Error).message});
        continue;
      }
      rejectUnknownKeys(record as unknown as Record<string, unknown>, CLOSED_KEYS.book, path, problems);
      if (record.schema_version !== 1) {
        problems.push({path, rule: "schema-version", detail: `expected 1, got ${String(record.schema_version)}`});
      }
      if (typeof record.id !== "string" || record.id.length === 0 || UNSAFE_ID.test(record.id)) {
        problems.push({path, rule: "safe-strings", detail: `unsafe book id '${String(record.id)}'`});
        continue;
      }
      if (bookIds.has(record.id)) {
        problems.push({path, rule: "duplicate-ids", detail: `duplicate book record '${record.id}'`});
      }
      bookIds.add(record.id);
      if (!clusterIds.has(record.cluster)) {
        problems.push({path, rule: "known-cluster", detail: `'${record.id}' references unknown cluster '${record.cluster}'`});
      }
      for (const kindred of record.kindred ?? []) {
        if (!bookIds.has(kindred) && !catalogSet.has(kindred) && !kindredSeenLater(kindred, booksDirectory)) {
          problems.push({path, rule: "dangling-kindred", detail: `'${record.id}' kindred '${kindred}' has no curation record`});
        }
      }
      if (catalogSet.has(record.id) === false) {
        // A book record may exist for an unpublished book; that is allowed.
      }
    }
  }

  // Every published catalog id must be curated (no uncategorized published ids).
  for (const id of catalogIds) {
    if (!bookIds.has(id)) {
      problems.push({path: "published-catalog.json", rule: "uncategorized-published", detail: `published id '${id}' has no curation record`});
    }
  }

  // Presentation groups: unique membership across groups, known books.
  const membership = new Map<string, string>();
  const groupMemberIds: string[] = [];
  for (const group of presentationsRecord?.groups ?? []) {
    if (UNSAFE_ID.test(group.id)) {
      problems.push({path: "presentations.json", rule: "safe-strings", detail: `unsafe group id '${group.id}'`});
    }
    const members = [...group.editions.map((edition) => edition.bookId), ...(group.suppressedAliases ?? [])];
    for (const memberId of members) {
      groupMemberIds.push(memberId);
      const previous = membership.get(memberId);
      if (previous !== undefined && previous !== group.id) {
        problems.push({path: "presentations.json", rule: "duplicate-presentation-membership", detail: `'${memberId}' belongs to both '${previous}' and '${group.id}'`});
      }
      membership.set(memberId, group.id);
      if (!bookIds.has(memberId) && !catalogSet.has(memberId)) {
        problems.push({path: "presentations.json", rule: "unknown-member", detail: `group '${group.id}' references unknown book '${memberId}'`});
      }
    }
  }

  if (problems.length > 0) return {problems, inventory: null};

  // Inventory + exact record hashes for the curation gate.
  const curationRecordHashes: Record<string, string> = {};
  const aggregate = createHash("sha256");
  const hashFile = (relative: string) => {
    const bytes = readFileSync(join(curationRoot, relative));
    const digest = createHash("sha256").update(bytes).digest("hex");
    curationRecordHashes[relative] = digest;
    aggregate.update(relative).update("\0").update(digest).update("\0");
  };
  hashFile("shelves.json");
  hashFile("presentations.json");
  hashFile("published-catalog.json");
  for (const name of readdirSync(booksDirectory).sort()) {
    if (name.endsWith(".json")) hashFile(`books/${name}`);
  }
  return {
    problems: [],
    inventory: {
      bookIds: [...bookIds].sort(),
      clusterIds: [...clusterIds].sort(),
      catalogIds: [...catalogIds].sort(),
      groupMemberIds: [...new Set(groupMemberIds)].sort(),
      curationRecordHashes,
      aggregateSha256: aggregate.digest("hex"),
    },
  };
}

function kindredSeenLater(kindred: string, booksDirectory: string): boolean {
  // Kindred may reference a record later in the same directory; the check
  // above runs per-file, so resolve against the full directory listing.
  return existsSync(join(booksDirectory, `${kindred.replace(/[^\w.-]/g, "-")}.json`));
}

export function curationFileStats(curationRoot: string): {path: string; bytes: number; mtimeMs: number}[] {
  const stats: {path: string; bytes: number; mtimeMs: number}[] = [];
  const walk = (directory: string, prefix: string) => {
    for (const name of readdirSync(directory).sort()) {
      const relative = prefix === "" ? name : `${prefix}/${name}`;
      const full = join(directory, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full, relative);
      else stats.push({path: relative, bytes: st.size, mtimeMs: st.mtimeMs});
    }
  };
  walk(curationRoot, "");
  return stats;
}
