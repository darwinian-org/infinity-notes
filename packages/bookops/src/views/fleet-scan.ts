// Fleet milestone scan: runs the canonical oracle across every book,
// caches results as a rebuildable projection in the BookOps runtime views.
// This is the data layer the work queue and dashboard consume.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { canonicalJson, sha256Hex } from "../evidence/fingerprint.ts";

export interface FleetBookStatus {
  book: string;
  milestone: string | null;
  blockerMilestone: string | null;
  blockerErrors: string[];
  workspaceRoot: string;
  hasNotes: boolean;
  hasManifest: boolean;
  manifestSchema: number | null;
}

export interface FleetScanResult {
  schema_version: 1;
  kind: "view/fleet-status";
  scanned_at: string;
  repository_root: string;
  total_books: number;
  milestone_counts: Record<string, number>;
  books: FleetBookStatus[];
  scan_duration_ms: number;
}

const FLEET_STATUS_PATH = ["views", "fleet-status.json"];

// Directories classified as non-books (demos, scaffolds, scripts-only).
// Falls back to a known set; the scan function reads the runtime classification.
const DEFAULT_EXCLUDED = new Set(["demo-01", "demo-basic", "deutsch", "harari", "mental-models"]);

function resolveExcluded(runtimeRoot: string): Set<string> {
  try {
    const classificationPath = join(runtimeRoot, "views", "inventory-classification.json");
    if (existsSync(classificationPath)) {
      const classification = JSON.parse(readFileSync(classificationPath, "utf8"));
      if (Array.isArray(classification.excluded)) {
        return new Set(classification.excluded);
      }
    }
  } catch {
    // Fall through to defaults
  }
  return DEFAULT_EXCLUDED;
}

function fleetStatusPath(runtimeRoot: string): string {
  return join(runtimeRoot, ...FLEET_STATUS_PATH);
}

export function readCachedFleetScan(runtimeRoot: string): FleetScanResult | null {
  const path = fleetStatusPath(runtimeRoot);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as FleetScanResult;
  } catch {
    return null;
  }
}

export function scanFleet({
  repositoryRoot,
  runtimeRoot,
  examplesRoot,
  forceRefresh = false,
}: {
  repositoryRoot: string;
  runtimeRoot: string;
  examplesRoot?: string;
  forceRefresh?: boolean;
}): FleetScanResult {
  // Serve from cache unless forced
  if (!forceRefresh) {
    const cached = readCachedFleetScan(runtimeRoot);
    if (cached !== null) return cached;
  }

  const examples = examplesRoot ?? join(repositoryRoot, "examples");
  const oracleScript = join(repositoryRoot, "scripts", "booklib", "derive-milestone.mjs");
  const excluded = resolveExcluded(runtimeRoot);
  const started = Date.now();

  const books: FleetBookStatus[] = [];
  const entries = existsSync(examples)
    ? readdirSync(examples, { withFileTypes: true })
        .filter((e) =>
          e.isDirectory()
          && !e.name.startsWith(".")
          && !e.name.includes("backup")
          && !e.name.includes("-rewrite-")
          && !excluded.has(e.name))
        .map((e) => e.name)
        .sort()
    : [];

  for (const book of entries) {
    const workspaceRoot = join(examples, book);
    const buildDir = join(workspaceRoot, "book-build");

    const hasNotes = existsSync(join(workspaceRoot, "notes"));
    const hasManifest = existsSync(join(buildDir, "source-manifest.json"));

    let manifestSchema: number | null = null;
    if (hasManifest) {
      try {
        const manifest = JSON.parse(readFileSync(join(buildDir, "source-manifest.json"), "utf8"));
        manifestSchema = typeof manifest.schema_version === "number" ? manifest.schema_version : null;
      } catch {
        // unreadable manifest
      }
    }

    // Books without a build directory can't be scanned
    if (!existsSync(buildDir)) {
      books.push({
        book,
        milestone: null,
        blockerMilestone: "mapped",
        blockerErrors: ["no book-build directory"],
        workspaceRoot,
        hasNotes,
        hasManifest,
        manifestSchema,
      });
      continue;
    }

    // Run the canonical oracle
    const proc = spawnSync(
      process.execPath,
      [oracleScript, "--json", workspaceRoot],
      { encoding: "utf8", timeout: 120_000, cwd: repositoryRoot },
    );

    // derive-milestone exits 1 when a book is blocked, but still emits valid
    // JSON on stdout. Parse the output regardless of exit code.
    if (proc.stdout.trim()) {
      try {
        const report = JSON.parse(proc.stdout);
        books.push({
          book,
          milestone: report.milestone ?? null,
          blockerMilestone: report.first_blocker?.milestone ?? null,
          blockerErrors: (report.first_blocker?.errors ?? []).slice(0, 3),
          workspaceRoot,
          hasNotes,
          hasManifest,
          manifestSchema,
        });
        continue;
      } catch {
        // fall through to error case
      }
    }

    // Oracle failed — record the failure honestly
    books.push({
      book,
      milestone: null,
      blockerMilestone: "scan-error",
      blockerErrors: [(proc.stderr || "oracle produced no output").split("\n")[0]],
      workspaceRoot,
      hasNotes,
      hasManifest,
      manifestSchema,
    });
  }

  // Aggregate milestone counts
  const milestoneCounts: Record<string, number> = {};
  for (const book of books) {
    const key = book.milestone ?? "null";
    milestoneCounts[key] = (milestoneCounts[key] ?? 0) + 1;
  }

  const result: FleetScanResult = {
    schema_version: 1,
    kind: "view/fleet-status",
    scanned_at: new Date().toISOString(),
    repository_root: resolve(repositoryRoot),
    total_books: books.length,
    milestone_counts: milestoneCounts,
    books,
    scan_duration_ms: Date.now() - started,
  };

  // Cache as a rebuildable projection
  const viewsDir = join(runtimeRoot, "views");
  if (!existsSync(viewsDir)) {
    mkdirSync(viewsDir, { recursive: true, mode: 0o700 });
  }
  writeFileSync(fleetStatusPath(runtimeRoot), `${JSON.stringify(result, null, 2)}\n`, { mode: 0o600 });

  return result;
}
