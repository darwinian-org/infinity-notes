import {existsSync, readFileSync} from "node:fs";
import {join} from "node:path";
import {describe, expect, it} from "vitest";

const packageRoot = join(import.meta.dirname, "..");
const rendererPath = join(packageRoot, "src", "views", "execution-graph.ts");
const capabilitiesPath = join(packageRoot, "src", "cli", "capabilities.ts");

describe("BookOps architecture execution graph", () => {
  it("has one evidence-backed capability catalog and architecture renderer", () => {
    expect(existsSync(capabilitiesPath)).toBe(true);
    expect(existsSync(rendererPath)).toBe(true);
  });

  it("renders current and target truth without claiming unfinished work is operational", async () => {
    const {BOOKOPS_CAPABILITIES} = await import("../src/cli/capabilities.ts");
    const {renderExecutionGraph} = await import("../src/views/execution-graph.ts");
    const html = renderExecutionGraph({
      capabilities: BOOKOPS_CAPABILITIES,
      generatedAt: "2026-08-23T12:00:00.000Z",
      sourceCommit: "7".repeat(40),
      evidenceSha256: "e".repeat(64),
      completedTasks: [1, 2, 3],
    });

    expect(html).toContain("BookOps Architecture &amp; Execution Atlas");
    expect(html).toContain("Current evidence");
    expect(html).toContain("Generation started");
    expect(html).toContain("Target architecture");
    expect(html).toContain("Private authoring");
    expect(html).toContain("Immutable publication");
    expect(html).toContain("Rollback recovery");
    expect(html).toContain("29-book rollout");
    expect(html).toContain("data-generated-at=\"2026-08-23T12:00:00.000Z\"");
    expect(html).toContain("7".repeat(40));
    expect(html).toContain("3 / 16");
    expect(html).not.toContain("25</p><p class=\"fig-label\">Operational");
    expect(html).not.toContain("CL-2 1");
  });

  it("uses isolated orthogonal flows and has no external runtime dependencies", async () => {
    const {BOOKOPS_CAPABILITIES} = await import("../src/cli/capabilities.ts");
    const {renderExecutionGraph} = await import("../src/views/execution-graph.ts");
    const html = renderExecutionGraph({
      capabilities: BOOKOPS_CAPABILITIES,
      generatedAt: "2026-08-23T12:00:00.000Z",
      sourceCommit: "7".repeat(40),
      evidenceSha256: "e".repeat(64),
      completedTasks: [1, 2, 3],
    });

    expect(html).toContain('data-flow="authoring"');
    expect(html).toContain('data-flow="runtime"');
    expect(html).toContain('data-flow="release"');
    expect(html).toContain('data-flow="rollout"');
    expect(html).toContain("flow-key");
    expect(html).not.toMatch(/<path[^>]+\sd="[^"]*\sC/);
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).not.toContain("https://");
  });

  it("renders rollout stages from completed-task evidence", async () => {
    const {BOOKOPS_CAPABILITIES} = await import("../src/cli/capabilities.ts");
    const {renderExecutionGraph} = await import("../src/views/execution-graph.ts");
    const html = renderExecutionGraph({
      capabilities: BOOKOPS_CAPABILITIES,
      generatedAt: "2026-08-23T12:00:00.000Z",
      sourceCommit: "7".repeat(40),
      evidenceSha256: "e".repeat(64),
      completedTasks: Array.from({length: 13}, (_, index) => index + 1),
    });

    expect(html).toMatch(/Register 29<\/strong><span>reviewed successor seed<\/span><em>operational<\/em>/);
    expect(html).toMatch(/Private canary<\/strong><span>Communist Manifesto<\/span><em>in progress<\/em>/);
    expect(html).toMatch(/Release \+ rollback<\/strong><span>Why We Sleep<\/span><em>human gated<\/em>/);
  });

  it("catalog entries distinguish implementation, CLI, integration, and canary proof", async () => {
    const {BOOKOPS_CAPABILITIES} = await import("../src/cli/capabilities.ts");
    expect(BOOKOPS_CAPABILITIES.length).toBeGreaterThan(12);
    expect(BOOKOPS_CAPABILITIES.every((capability) => !capability.command.includes("|"))).toBe(true);
    for (const capability of BOOKOPS_CAPABILITIES) {
      expect(typeof capability.implemented).toBe("boolean");
      expect(typeof capability.cli_exposed).toBe("boolean");
      expect(typeof capability.integration_tested).toBe("boolean");
      expect(typeof capability.live_canary).toBe("boolean");
      if (capability.status === "operational") {
        expect(capability.cli_exposed).toBe(true);
        expect(capability.integration_tested).toBe(true);
      }
    }
  });
});
