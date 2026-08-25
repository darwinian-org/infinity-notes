// Work queue generator: computes pending actionable tasks from live state.
// Reads the fleet scan, BookOps registry, blockers, and events — then
// derives work items (W1–W7) that an AI worker can pick up and execute.
// Work items are computed, never stored: regenerating always reflects
// the current state.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { FleetScanResult, FleetBookStatus } from "./fleet-scan.ts";
import { listActiveBlockers } from "../domain/blockers.ts";
import { listLocalPresentations } from "../stores/registry.ts";

export type WorkItemType =
  | "W1" // Advance milestone (editorial work)
  | "W2" // Fix quote warnings
  | "W3" // Legacy schema migration
  | "W4" // Identity resolution
  | "W5" // Register unregistered book
  | "W6" // Deploy to production
  | "W7" // Operational gate (deferred)
  | "W8"; // Source acquisition needed

export interface WorkItem {
  id: string;
  type: WorkItemType;
  type_label: string;
  priority: number;
  book: string;
  description: string;
  current_milestone: string | null;
  blocker_milestone: string | null;
  first_error: string | null;
  skill: string;
  workspace_root: string;
  verify_command: string;
  report_command: string;
  dependencies: string[];
  action_status: "ready" | "human-gated" | "blocked";
}

export interface WorkQueue {
  schema_version: 1;
  kind: "view/work-queue";
  generated_at: string;
  total_items: number;
  by_type: Record<string, number>;
  by_priority: Record<string, number>;
  items: WorkItem[];
}

const TYPE_LABELS: Record<WorkItemType, string> = {
  W1: "Advance Milestone",
  W2: "Fix Quote Warnings",
  W3: "Legacy Schema Migration",
  W4: "Identity Resolution",
  W5: "Register Unregistered Book",
  W6: "Deploy to Production",
  W7: "Operational Gate",
  W8: "Source Acquisition Needed",
};

const SKILL_BY_TYPE: Record<WorkItemType, string> = {
  W1: "author-infinity-notes-book",
  W2: "audit-infinity-notes-book",
  W3: "setup-infinity-notes-project",
  W4: "setup-infinity-notes-project",
  W5: "setup-infinity-notes-project",
  W6: "publish-infinity-notes-book",
  W7: "setup-infinity-notes-project",
  W8: "setup-infinity-notes-project",
};

// Books that can be advanced by editorial work (not rights/identity issues)
const EDITORIAL_BLOCKERS = new Set([
  "mapped",
  "gap-accepted",
  "graph-approved",
  "sections-authored",
  "rendered",
  "decoder-accepted",
  "private-authoring-complete",
]);
const HUMAN_GATED_BLOCKERS = new Set([
  "gap-accepted",
  "graph-approved",
  "decoder-accepted",
  "private-authoring-complete",
  "release-eligible",
]);

function makeWorkItem(
  type: WorkItemType,
  priority: number,
  book: string,
  description: string,
  fleetBook: FleetBookStatus | null,
  extra?: Partial<WorkItem>,
): WorkItem {
  const workspaceRoot = `examples/${book}`;
  const firstError = fleetBook?.blockerErrors[0] ?? null;
  const safeFirstError = firstError && fleetBook
    ? firstError.split(fleetBook.workspaceRoot).join(workspaceRoot)
    : firstError;
  return {
    id: `${type}-${book}`.replace(/[^a-zA-Z0-9-]/g, "-"),
    type,
    type_label: TYPE_LABELS[type],
    priority,
    book,
    description,
    current_milestone: fleetBook?.milestone ?? null,
    blocker_milestone: fleetBook?.blockerMilestone ?? null,
    first_error: safeFirstError,
    skill: SKILL_BY_TYPE[type],
    workspace_root: workspaceRoot,
    verify_command: `node scripts/booklib/derive-milestone.mjs ${workspaceRoot}`,
    report_command: `pnpm bookops scan ${workspaceRoot}`,
    dependencies: [],
    action_status: "ready",
    ...extra,
  };
}

// Milestone to priority mapping (lower = more urgent)
function milestoneToPriority(milestone: string | null): number {
  switch (milestone) {
    case "release-eligible": return 1;
    case "private-authoring-complete": return 2;
    case "decoder-accepted": return 3;
    case "sections-authored":
    case "rendered": return 4;
    case "graph-approved": return 5;
    case "gap-accepted": return 6;
    default: return 7; // mapped or null
  }
}

export function generateWorkQueue({
  fleetScan,
  runtimeRoot,
}: {
  fleetScan: FleetScanResult;
  runtimeRoot: string;
}): WorkQueue {
  const items: WorkItem[] = [];
  const registeredBooks = new Set(listLocalPresentations(runtimeRoot));
  const blockers = listActiveBlockers(runtimeRoot);
  const blockersByBook = new Map<string, typeof blockers>();
  for (const blocker of blockers) {
    if (blocker.presentation_id === null) continue;
    const list = blockersByBook.get(blocker.presentation_id) ?? [];
    list.push(blocker);
    blockersByBook.set(blocker.presentation_id, list);
  }

  for (const fleetBook of fleetScan.books) {
    const { book, milestone, blockerMilestone, blockerErrors } = fleetBook;

    // W6: Deploy to production (release-eligible but not deployed)
    if (fleetBook.releaseMilestone === "release-eligible" || milestone === "release-eligible") {
      items.push(makeWorkItem("W6", 1, book,
        `Deploy ${book} to production through the immutable release protocol`,
        fleetBook, {
          current_milestone: "release-eligible",
          verify_command: `node scripts/booklib/derive-milestone.mjs --release examples/${book}`,
          action_status: "human-gated",
        }));
      continue;
    }

    // W1 (special): PAC books need closure gates checked to reach release-eligible.
    // The fleet scan runs in draft mode, so PAC is the highest it can report.
    // These books need their 5 closure gates evaluated under release mode.
    if (milestone === "private-authoring-complete" && blockerMilestone === null) {
      items.push(makeWorkItem("W1", 2, book,
        `Complete closure gates for ${book} to reach release-eligible (quotation rights, persisted audit, identity, decoder provenance, welcome)`,
        fleetBook, {
          verify_command: `node scripts/booklib/derive-milestone.mjs --release examples/${book}`,
        }));
      continue;
    }

    // W3: Legacy schema migration (schema-v1 manifest)
    if (fleetBook.manifestSchema === 1) {
      items.push(makeWorkItem("W3", 6, book,
        `Migrate ${book} from legacy schema-v1 to schema-v2 source manifest`,
        fleetBook, {
          verify_command: `node scripts/booklib/derive-milestone.mjs examples/${book}`,
        }));
      continue;
    }

    // W4: Identity resolution (has identity blocker in BookOps)
    const bookBlockers = blockersByBook.get(book) ?? [];
    const identityBlocker = bookBlockers.find((b) =>
      b.resolver_class === "human-identity-resolution");
    if (identityBlocker !== undefined) {
      items.push(makeWorkItem("W4", 5, book,
        `Resolve identity conflict for ${book}: ${identityBlocker.reason}`,
        fleetBook));
      continue;
    }

    // W8: Source acquisition needed — book has meta/build but no source
    // manifest and no notes (skeleton awaiting source material)
    if (!fleetBook.hasManifest && !fleetBook.hasNotes && fleetBook.manifestSchema === null) {
      items.push(makeWorkItem("W8", 7, book,
        `Acquire source material and create a source manifest for ${book}`,
        fleetBook, {
          verify_command: `node scripts/booklib/derive-milestone.mjs examples/${book}`,
        }));
      continue;
    }

    // W5: Register unregistered book (only when we have a valid registry;
    // without a runtime the book isn't expected to be registered)
    if (registeredBooks.size > 0 && !registeredBooks.has(book) && fleetBook.hasManifest) {
      items.push(makeWorkItem("W5", 7, book,
        `Register ${book} through a reviewed successor migration before baseline adoption`,
        fleetBook, {
          verify_command: `pnpm bookops scan examples/${book}`,
          report_command: "pnpm bookops status --json",
          action_status: "blocked",
        }));
      continue;
    }

    // W1: Advance milestone (editorial work)
    if (blockerMilestone !== null && EDITORIAL_BLOCKERS.has(blockerMilestone)) {
      const priority = milestoneToPriority(milestone);
      items.push(makeWorkItem("W1", priority, book,
        `Advance ${book} from ${milestone ?? "none"} past ${blockerMilestone}`,
        fleetBook, HUMAN_GATED_BLOCKERS.has(blockerMilestone)
          ? {action_status: "human-gated"} : {}));
      continue;
    }

    // Unknown blocker type — surface as W1 with lowest priority
    if (milestone === null && fleetBook.hasManifest) {
      items.push(makeWorkItem("W1", 8, book,
        `Investigate ${book}: blocked at ${blockerMilestone ?? "unknown"} — ${blockerErrors[0] ?? "no specific error"}`,
        fleetBook));
    }
  }

  // Sort by priority (lower first), then by book name
  items.sort((a, b) => a.priority - b.priority || a.book.localeCompare(b.book));

  // Aggregate counts
  const byType: Record<string, number> = {};
  const byPriority: Record<string, number> = {};
  for (const item of items) {
    byType[item.type] = (byType[item.type] ?? 0) + 1;
    const pKey = `P${item.priority}`;
    byPriority[pKey] = (byPriority[pKey] ?? 0) + 1;
  }

  return {
    schema_version: 1,
    kind: "view/work-queue",
    generated_at: new Date().toISOString(),
    total_items: items.length,
    by_type: byType,
    by_priority: byPriority,
    items,
  };
}
