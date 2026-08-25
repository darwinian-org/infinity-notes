import { describe, expect, it } from "vitest";
import {
  assertSupportedSnapshot,
  classifyPane,
  detectStall,
  type HerdrPane,
  type HerdrSnapshot,
} from "../src/integrations/herdr/contracts.ts";
import { herdrClient, HerdrOfflineError, parseSnapshot, type HerdrExecutor } from "../src/integrations/herdr/client.ts";
import {
  assertReviewedNamedSession,
  codexLaunchArguments,
  composePaneIdentity,
  samePaneIdentity,
} from "../src/integrations/herdr/identity.ts";

function snapshot(overrides: Partial<HerdrSnapshot> = {}): HerdrSnapshot {
  return {
    server_version: "0.8.0",
    protocol: 19,
    schema: 1,
    panes: [],
    ...overrides,
  };
}

function pane(overrides: Partial<HerdrPane> = {}): HerdrPane {
  return {
    session_id: "bookops-canary",
    pane_id: "pane-1",
    terminal_id: "term-1",
    state: "working",
    state_change_sequence: 5,
    pane_revision: 12,
    pid: 4321,
    ...overrides,
  };
}

function fakeExecutor(raw: string, records: string[] = [], processInfo?: string): HerdrExecutor {
  return {
    snapshot: () => raw,
    ...(processInfo ? {processInfo: () => processInfo} : {}),
    sendKeys: (paneId, text) => records.push(`keys:${paneId}:${text}`),
    newPane: (sessionId, command) => {
      records.push(`pane:${sessionId}:${command.join(" ")}`);
      return "pane-new";
    },
  };
}

describe("herdr contract", () => {
  it("accepts the supported tuple and refuses every mismatch", () => {
    expect(() => assertSupportedSnapshot(snapshot())).not.toThrow();
    expect(() => assertSupportedSnapshot(snapshot({server_version: "0.7.9"}))).toThrow(/version/);
    expect(() => assertSupportedSnapshot(snapshot({protocol: 18}))).toThrow(/protocol/);
    expect(() => assertSupportedSnapshot(snapshot({schema: 2}))).toThrow(/schema/);
  });

  it("rejects malformed and incomplete snapshots", () => {
    expect(() => parseSnapshot("{not json")).toThrow(/not valid JSON/);
    expect(() => parseSnapshot(JSON.stringify({server_version: "0.8.0"}))).toThrow(/unsupported herdr protocol/);
  });
});

describe("herdr client", () => {
  it("parses snapshots offline but refuses control operations without HERDR_ENV=1", () => {
    const raw = JSON.stringify(snapshot({panes: [pane()]}));
    const offline = herdrClient(fakeExecutor(raw), {});
    expect(offline.snapshot().panes).toHaveLength(1);
    expect(() => offline.sendKeys("pane-1", "hi")).toThrow(HerdrOfflineError);
    expect(() => offline.newPane("s", ["echo"])).toThrow(HerdrOfflineError);

    const records: string[] = [];
    const online = herdrClient(fakeExecutor(raw, records), {HERDR_ENV: "1"});
    online.sendKeys("pane-1", "hello");
    online.newPane("bookops-canary", ["codex"]);
    expect(records).toEqual(["keys:pane-1:hello", "pane:bookops-canary:codex"]);
  });

  it("finds a reviewed parent pane by globally unique pane ID without conflating server and workspace identity", () => {
    const raw = JSON.stringify({id: "snapshot", result: {snapshot: {
      version: "0.8.0", protocol: 19, schema: 1,
      panes: [{workspace_id: "w1", pane_id: "w1:p1", terminal_id: "term-1",
        agent_status: "unknown", state_change_sequence: 0, revision: 0, pid: 4321}],
    }}});
    const client = herdrClient(fakeExecutor(raw), {});
    expect(client.findPaneById("w1:p1")).toMatchObject({session_id: "w1", pane_id: "w1:p1"});
    expect(client.findPane("i332-bookops", "w1:p1")).toBeUndefined();
  });

  it("hydrates the live pane PID from HerdR process-info instead of inventing it in snapshots", () => {
    const raw = JSON.stringify({id: "snapshot", result: {snapshot: {
      version: "0.8.0", protocol: 19, schema: 1,
      panes: [{workspace_id: "w1", pane_id: "w1:p2", terminal_id: "term-2",
        agent_status: "idle", state_change_sequence: 3, revision: 5}],
    }}});
    const processInfo = JSON.stringify({id: "process", result: {process_info: {
      pane_id: "w1:p2", shell_pid: 40000,
      foreground_processes: [{name: "codex", pid: 42573, argv: ["codex"]}],
    }}});
    const client = herdrClient(fakeExecutor(raw, [], processInfo), {});
    expect(client.findLivePaneById("w1:p2")).toMatchObject({pane_id: "w1:p2", pid: 42573});
  });
});

describe("pane identity", () => {
  const probe = (pid: number) => ({
    processStart: (candidate: number) => candidate === pid ? "2026-08-18T00:00:00.000Z" : null,
  });

  it("composes identity from every component and requires a live pid", () => {
    const identity = composePaneIdentity(pane(), probe(4321));
    expect(identity).toMatchObject({agentSessionId: "bookops-canary", paneId: "pane-1", pid: 4321});
    expect(composePaneIdentity(pane({pid: null}), probe(0))).toBeNull();
    expect(composePaneIdentity(pane({pid: 9999}), probe(4321))).toBeNull();
  });

  it("adoption requires exact identity agreement", () => {
    const identity = composePaneIdentity(pane(), probe(4321))!;
    expect(samePaneIdentity(identity, composePaneIdentity(pane(), probe(4321))!)).toBe(true);
    expect(samePaneIdentity(identity, composePaneIdentity(pane({state_change_sequence: 6}), probe(4321))!)).toBe(false);
    expect(samePaneIdentity(identity, composePaneIdentity(pane({pane_revision: 13}), probe(4321))!)).toBe(false);
    expect(composePaneIdentity(pane({pid: 4444}), probe(4321))).toBeNull();
  });
});

describe("state classification and stalls", () => {
  it("maps states to scheduling semantics", () => {
    expect(classifyPane(pane({state: "working"}))).toEqual({kind: "working"});
    expect(classifyPane(pane({state: "idle"}))).toEqual({kind: "settled-awaiting-verification", pane: "idle"});
    expect(classifyPane(pane({state: "done"}))).toEqual({kind: "settled-awaiting-verification", pane: "done"});
    expect(classifyPane(pane({state: "blocked"}))).toEqual({kind: "blocked"});
    expect(classifyPane(pane({state: "unknown"}))).toEqual({kind: "unknown", leasePreserved: true});
    expect(classifyPane(undefined)).toEqual({kind: "missing", suspect: true});
  });

  it("detects prompt stalls as unchanged state-change sequences", () => {
    expect(detectStall({state_change_sequence: 5, state: "working"}, pane({state_change_sequence: 5}))).toBe(true);
    expect(detectStall({state_change_sequence: 5, state: "working"}, pane({state_change_sequence: 6}))).toBe(false);
    expect(detectStall({state_change_sequence: 5, state: "idle"}, pane({state_change_sequence: 5}))).toBe(false);
    expect(detectStall(null, pane())).toBe(false);
  });
});

describe("launch and session requirements", () => {
  it("builds the verified Codex launch arguments", () => {
    const args = codexLaunchArguments({repositoryRoot: "/repo", promptText: "PROMPT"});
    expect(args).toEqual([
      "codex", "exec",
      "--model", "gpt-5.6-sol",
      "--config", 'reasoning_effort="medium"',
      "--sandbox", "workspace-write",
      "--ask-for-approval", "never",
      "--cd", "/repo",
      "PROMPT",
    ]);
  });

  it("requires an operator-reviewed named session and pane identity", () => {
    expect(() => assertReviewedNamedSession("", null)).toThrow(/named HerdR session/);
    expect(() => assertReviewedNamedSession("bookops-canary", " ")).toThrow(/pane identity/);
    expect(() => assertReviewedNamedSession("bookops-canary", "pane-1")).not.toThrow();
  });
});
