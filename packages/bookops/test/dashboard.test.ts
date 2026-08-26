import { describe, expect, it } from "vitest";
import { chmodSync, existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateWorkQueue, type WorkItem } from "../src/views/work-queue.ts";
import { renderDashboard, writeDashboard } from "../src/views/dashboard.ts";
import { scanFleet, type FleetScanResult, type FleetBookStatus } from "../src/views/fleet-scan.ts";

function fleetBook(overrides: Partial<FleetBookStatus> = {}): FleetBookStatus {
  return {
    book: "test-book",
    milestone: "gap-accepted",
    blockerMilestone: "graph-approved",
    blockerErrors: ["claim-ledger.json: required artifact is missing"],
    releaseMilestone: null,
    releaseBlockerMilestone: "graph-approved",
    releaseBlockerErrors: ["claim-ledger.json: required artifact is missing"],
    workspaceRoot: "examples/test-book",
    hasNotes: true,
    hasManifest: true,
    manifestSchema: 2,
    ...overrides,
  };
}

function fleetScan(books: FleetBookStatus[]): FleetScanResult {
  const counts: Record<string, number> = {};
  for (const b of books) {
    const key = b.milestone ?? "null";
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return {
    schema_version: 1,
    kind: "view/fleet-status",
    scanned_at: new Date().toISOString(),
    repository_root: "/repo",
    total_books: books.length,
    milestone_counts: counts,
    books,
    scan_duration_ms: 100,
  };
}

describe("work queue generator", () => {
  it("generates W6 deploy tasks for release-eligible books", () => {
    const scan = fleetScan([fleetBook({
      book: "ready-book",
      milestone: "private-authoring-complete",
      blockerMilestone: null,
      blockerErrors: [],
      releaseMilestone: "release-eligible",
      releaseBlockerMilestone: null,
      releaseBlockerErrors: [],
    })]);
    const queue = generateWorkQueue({ fleetScan: scan, runtimeRoot: "/tmp/nonexistent" });
    expect(queue.total_items).toBe(1);
    expect(queue.items[0]?.type).toBe("W6");
    expect(queue.items[0]?.skill).toBe("publish-infinity-notes-book");
    expect(queue.items[0]?.verify_command).toContain("derive-milestone");
    expect(queue.items[0]?.verify_command).toContain("--release");
  });

  it("never presents adoption as registration for an unregistered book", () => {
    const root = mkdtempSync(join(tmpdir(), "dashboard-registration-"));
    try {
      const scan = fleetScan([fleetBook({book: "new-book", milestone: null, blockerMilestone: "mapped"})]);
      mkdirSync(join(root, "registry", "books"), {recursive: true});
      writeFileSync(join(root, "registry", "books", "existing.json"), "{}\n");

      const queue = generateWorkQueue({fleetScan: scan, runtimeRoot: root});

      expect(queue.items[0]?.type).toBe("W5");
      expect(queue.items[0]?.action_status).toBe("blocked");
      expect(queue.items[0]?.verify_command).not.toContain("--apply");
      expect(queue.items[0]?.description).toMatch(/reviewed successor migration/i);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("redacts canonical absolute roots from disposable work projections", () => {
    const scan = fleetScan([fleetBook({book: "private-path", workspaceRoot: "/Users/operator/repo/examples/private-path",
      blockerErrors: ["missing (/Users/operator/repo/examples/private-path/book-build/map.json)"]})]);
    const queue = generateWorkQueue({fleetScan: scan, runtimeRoot: "/tmp/nonexistent"});
    const html = renderDashboard({fleetScan: scan, workQueue: queue});
    expect(JSON.stringify(queue)).not.toContain("/Users/");
    expect(html).not.toContain("/Users/");
    expect(html).toContain("examples/private-path/book-build/map.json");
  });

  it("generates W3 for legacy schema-v1 books", () => {
    const scan = fleetScan([fleetBook({ book: "legacy", manifestSchema: 1, milestone: null, blockerMilestone: "mapped" })]);
    const queue = generateWorkQueue({ fleetScan: scan, runtimeRoot: "/tmp/nonexistent" });
    expect(queue.items[0]?.type).toBe("W3");
    expect(queue.items[0]?.skill).toBe("setup-infinity-notes-project");
  });

  it("generates W1 for books with editorial blockers, sorted by priority", () => {
    const scan = fleetScan([
      fleetBook({ book: "close-book", milestone: "decoder-accepted", blockerMilestone: "private-authoring-complete" }),
      fleetBook({ book: "far-book", milestone: "gap-accepted", blockerMilestone: "graph-approved" }),
    ]);
    const queue = generateWorkQueue({ fleetScan: scan, runtimeRoot: "/tmp/nonexistent" });
    expect(queue.items).toHaveLength(2);
    expect(queue.items[0]?.book).toBe("close-book"); // higher priority (closer to release)
    expect(queue.items[0]?.priority).toBeLessThan(queue.items[1]!.priority);
    expect(queue.items.every((i) => i.type === "W1")).toBe(true);
  });

  it("keeps accountable human gates out of the agent-ready queue", () => {
    const scan = fleetScan([
      fleetBook({book: "needs-gap", milestone: "mapped", blockerMilestone: "gap-accepted"}),
      fleetBook({book: "needs-graph", milestone: "gap-accepted", blockerMilestone: "graph-approved"}),
      fleetBook({book: "needs-sections", milestone: "graph-approved", blockerMilestone: "sections-authored"}),
      fleetBook({book: "needs-decoder", milestone: "rendered", blockerMilestone: "decoder-accepted"}),
      fleetBook({book: "needs-private-review", milestone: "decoder-accepted", blockerMilestone: "private-authoring-complete"}),
    ]);
    const queue = generateWorkQueue({fleetScan: scan, runtimeRoot: "/tmp/nonexistent"});
    expect(queue.items.find((item) => item.book === "needs-sections")?.action_status).toBe("ready");
    expect(queue.items.find((item) => item.book === "needs-gap")?.action_status).toBe("ready");
    expect(queue.items.find((item) => item.book === "needs-decoder")?.action_status).toBe("ready");
    for (const book of ["needs-graph", "needs-private-review"]) {
      expect(queue.items.find((item) => item.book === book)?.action_status).toBe("human-gated");
    }
  });

  it("every work item carries a verify command and skill", () => {
    const scan = fleetScan([
      fleetBook({ book: "a", milestone: "release-eligible" }),
      fleetBook({ book: "b", milestone: "gap-accepted" }),
      fleetBook({ book: "c", manifestSchema: 1, milestone: null }),
    ]);
    const queue = generateWorkQueue({ fleetScan: scan, runtimeRoot: "/tmp/nonexistent" });
    for (const item of queue.items) {
      expect(item.verify_command.length).toBeGreaterThan(0);
      expect(item.skill.length).toBeGreaterThan(0);
      expect(item.description.length).toBeGreaterThan(0);
    }
  });
});

describe("dashboard renderer", () => {
  it("produces valid HTML with work cards and fleet overview", () => {
    const scan = fleetScan([
      fleetBook({ book: "ready", milestone: "release-eligible", blockerMilestone: null }),
      fleetBook({ book: "mid", milestone: "gap-accepted", blockerMilestone: "graph-approved" }),
    ]);
    const queue = generateWorkQueue({ fleetScan: scan, runtimeRoot: "/tmp/nonexistent" });
    const html = renderDashboard({
      fleetScan: scan,
      workQueue: queue,
      generatedAt: "2026-08-23T12:00:00.000Z",
      runtimeSummary: {
        registeredPresentations: 1,
        blockerRecords: 2,
        unsettledAttempts: 3,
        cohortSize: 29,
        cohortRegistered: 0,
        cohortMappingBlocked: 29,
      },
    });

    expect(html).toContain("<!doctype html>");
    expect(html).toContain("BookOps Control Room");
    expect(html).toContain("Generation started");
    expect(html).toContain("work-card");
    expect(html).toContain("milestone-bar");
    expect(html).toContain("Verify");
    expect(html).toContain("Release eligible");
    expect(html).toContain("Unsettled attempts");
    expect(html).toContain("29-book cohort");
    expect(html).toContain("data-generated-at=\"2026-08-23T12:00:00.000Z\"");
    expect(html).not.toContain("cache age: 0min");
    expect(html).not.toMatch(/[ \t]+$/mu);
    // No unreplaced placeholders
    expect(html).not.toMatch(/__[A-Z0-9]+__/);
  });

  it("distinguishes no achieved milestone from books blocked at a next gate", () => {
    const scan = fleetScan([
      fleetBook({book: "none", milestone: null, blockerMilestone: "mapped"}),
      fleetBook({book: "rendered", milestone: "rendered", blockerMilestone: "decoder-accepted"}),
      fleetBook({book: "ready", milestone: "private-authoring-complete", blockerMilestone: null,
        releaseMilestone: "release-eligible", releaseBlockerMilestone: null}),
    ]);
    const queue = generateWorkQueue({fleetScan: scan, runtimeRoot: "/tmp/nonexistent"});
    const html = renderDashboard({fleetScan: scan, workQueue: queue,
      generatedAt: "2026-08-23T12:00:00.000Z"});

    expect(html).toMatch(/No milestone<\/span>[\s\S]*?<strong>1<\/strong>/);
    expect(html).toMatch(/Blocked at next gate<\/span>[\s\S]*?<strong>2<\/strong>/);
    expect(html).toMatch(/Release eligible<\/span>[\s\S]*?<strong>1<\/strong>/);
  });

  it("writes the dashboard to disk", () => {
    const root = mkdtempSync(join(tmpdir(), "dashboard-test-"));
    try {
      const scan = fleetScan([fleetBook()]);
      const queue = generateWorkQueue({ fleetScan: scan, runtimeRoot: "/tmp/nonexistent" });
      const html = renderDashboard({ fleetScan: scan, workQueue: queue });
      const outputPath = join(root, "dashboard.html");
      writeDashboard({ html, outputPath });
      const written = readFileSync(outputPath, "utf8");
      expect(written).toContain("Work Queue Dashboard");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("fleet scan cache", () => {
  it("supports a fresh read-only scan without creating or replacing the cache", () => {
    const root = mkdtempSync(join(tmpdir(), "fleet-cache-readonly-"));
    try {
      const runtimeRoot = join(root, ".infinity-notes", "bookops");
      const examplesRoot = join(root, "examples");
      mkdirSync(examplesRoot, {recursive: true});

      const result = scanFleet({repositoryRoot: root, runtimeRoot, examplesRoot,
        forceRefresh: true, persistResult: false});

      expect(result.total_books).toBe(0);
      expect(existsSync(join(runtimeRoot, "views", "fleet-status.json"))).toBe(false);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });

  it("replaces an existing permissive cache with an owner-only record", () => {
    const root = mkdtempSync(join(tmpdir(), "fleet-cache-mode-"));
    try {
      const runtimeRoot = join(root, ".infinity-notes", "bookops");
      const cachePath = join(runtimeRoot, "views", "fleet-status.json");
      const examplesRoot = join(root, "examples");
      mkdirSync(join(runtimeRoot, "views"), {recursive: true, mode: 0o700});
      mkdirSync(examplesRoot, {recursive: true});
      writeFileSync(cachePath, "{}\n", {mode: 0o644});
      chmodSync(cachePath, 0o644);

      scanFleet({
        repositoryRoot: root,
        runtimeRoot,
        examplesRoot,
        forceRefresh: true,
      });

      expect(statSync(cachePath).mode & 0o777).toBe(0o600);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});
