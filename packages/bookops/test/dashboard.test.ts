import { describe, expect, it } from "vitest";
import { chmodSync, mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, statSync } from "node:fs";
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
    const scan = fleetScan([fleetBook({ book: "ready-book", milestone: "release-eligible", blockerMilestone: null, blockerErrors: [] })]);
    const queue = generateWorkQueue({ fleetScan: scan, runtimeRoot: "/tmp/nonexistent" });
    expect(queue.total_items).toBe(1);
    expect(queue.items[0]?.type).toBe("W6");
    expect(queue.items[0]?.skill).toBe("publish-infinity-notes-book");
    expect(queue.items[0]?.verify_command).toContain("derive-milestone");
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
    const html = renderDashboard({ fleetScan: scan, workQueue: queue });

    expect(html).toContain("<!doctype html>");
    expect(html).toContain("Work Queue Dashboard");
    expect(html).toContain("work-card");
    expect(html).toContain("milestone-bar");
    expect(html).toContain("Verify");
    // No unreplaced placeholders
    expect(html).not.toMatch(/__[A-Z0-9]+__/);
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
