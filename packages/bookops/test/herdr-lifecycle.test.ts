import { describe, expect, it } from "vitest";
import { herdrClient, type HerdrExecutor } from "../src/integrations/herdr/client.ts";
import { classifyPane, detectStall, type HerdrPane, type HerdrSnapshot } from "../src/integrations/herdr/contracts.ts";
import { assertReviewedNamedSession, composePaneIdentity } from "../src/integrations/herdr/identity.ts";
import {boundedHerdrAgentName, dispatchHerdrAssignments, shellHerdrExecutor} from "../src/integrations/herdr/shell-executor.ts";

// Fake executor scripted by test cases: every snapshot() returns the
// current scripted state, exactly like a recorded herdr session.
class ScriptedExecutor implements HerdrExecutor {
  public states: HerdrPane[] = [];
  public log: string[] = [];

  snapshot(): string {
    return JSON.stringify({
      server_version: "0.8.0", protocol: 19, schema: 1, panes: this.states,
    } satisfies HerdrSnapshot);
  }

  sendKeys(paneId: string, text: string): void {
    this.log.push(`keys:${paneId}:${text.slice(0, 40)}`);
  }

  newPane(sessionId: string, command: string[]): string {
    this.log.push(`pane:${sessionId}:${command[0]}`);
    this.states.push({
      session_id: sessionId, pane_id: `pane-${this.states.length + 1}`,
      terminal_id: "term-1", state: "working", state_change_sequence: 1,
      pane_revision: 1, pid: 5000 + this.states.length,
    });
    return `pane-${this.states.length}`;
  }
}

function stepPane(executor: ScriptedExecutor, index: number, overrides: Partial<HerdrPane>): void {
  executor.states[index] = {...executor.states[index]!, ...overrides};
}

describe("lifecycle with a fake executor", () => {
  it("derives deterministic collision-resistant agent names within HerdR's 32-character limit", () => {
    const first = boundedHerdrAgentName("the-communist-manifesto-sections-authored");
    const second = boundedHerdrAgentName("the-communist-manifesto-rendered");
    expect(first).toMatch(/^[a-z][a-z0-9_-]{0,31}$/);
    expect(first.length).toBeLessThanOrEqual(32);
    expect(first).toBe(boundedHerdrAgentName("the-communist-manifesto-sections-authored"));
    expect(second).not.toBe(first);
    expect(boundedHerdrAgentName("book-a-map")).toBe("book-a-map");
  });

  it("binds dispatch to the real HerdR 0.8 pane, agent-start, and prompt grammar", () => {
    const calls: string[][] = [];
    const run = (args: string[]) => {
      calls.push(args);
      if (args.includes("api")) return JSON.stringify({id: "x", result: {snapshot: {version: "0.8.0", protocol: 19, schema: 1, panes: []}}});
      if (args.includes("pane") && args.includes("split")) return JSON.stringify({id: "x", result: {pane_id: "w1:p2"}});
      return JSON.stringify({id: "x", result: {success: true}});
    };
    const executor = shellHerdrExecutor({run, cwd: "/repo", sessionName: "bookops-i332"});
    const client = herdrClient(executor, {HERDR_ENV: "1"});
    const dispatched = dispatchHerdrAssignments({client, reviewedSessionName: "bookops-i332", parentPaneId: "w1:p1",
      assignments: [{name: "book-a-map", prompt: "Map book-a", writableRoot: "/private/library/examples/book-a"}]});
    expect(dispatched).toEqual([{name: "book-a-map", paneId: "w1:p2"}]);
    expect(calls).toEqual([
      ["--session", "bookops-i332", "pane", "split", "--pane", "w1:p1", "--direction", "right", "--cwd", "/repo", "--no-focus"],
      ["--session", "bookops-i332", "agent", "start", "book-a-map", "--kind", "codex", "--pane", "w1:p2", "--", "--ask-for-approval", "never", "--add-dir", "/private/library/examples/book-a"],
      ["--session", "bookops-i332", "agent", "prompt", "w1:p2", "Map book-a"],
    ]);
  });

  it("waits for a newly split pane to become an available shell before starting its agent", () => {
    const calls: string[][] = [];
    const waits: number[] = [];
    let starts = 0;
    const run = (args: string[]) => {
      calls.push(args);
      if (args.includes("pane") && args.includes("split")) {
        return JSON.stringify({id: "x", result: {pane_id: "w1:p2"}});
      }
      if (args.includes("agent") && args.includes("start") && starts++ === 0) {
        throw new Error("agent_pane_busy: target pane is not an available shell");
      }
      return JSON.stringify({id: "x", result: {success: true}});
    };
    const executor = shellHerdrExecutor({run, sleep: (milliseconds) => waits.push(milliseconds),
      cwd: "/repo", sessionName: "bookops-i332"});
    expect(executor.newPane("w1:p1", ["the-communist-manifesto-sections-authored", "/private/library/examples/book-a"]))
      .toBe("w1:p2");
    expect(starts).toBe(2);
    expect(waits).toEqual([50]);
    expect(calls.filter((args) => args.includes("start"))).toHaveLength(2);
  });

  it("walks start → working → settled → verification without ever advancing editorial evidence", () => {
    const executor = new ScriptedExecutor();
    const client = herdrClient(executor, {HERDR_ENV: "1"});
    assertReviewedNamedSession("bookops-lifecycle", null);
    const paneId = client.newPane("bookops-lifecycle", ["codex"]);
    expect(paneId).toBe("pane-1");

    const working = classifyPane(client.findPane("bookops-lifecycle", "pane-1"));
    expect(working).toEqual({kind: "working"});

    // A stalled prompt: sequence unchanged while working.
    stepPane(executor, 0, {});
    expect(detectStall({state_change_sequence: 1, state: "working"}, executor.states[0]!)).toBe(true);
    stepPane(executor, 0, {state_change_sequence: 2, state: "idle"});

    const settled = classifyPane(client.findPane("bookops-lifecycle", "pane-1"));
    expect(settled).toEqual({kind: "settled-awaiting-verification", pane: "idle"});
    // Settled is only an observation: the coordinator dispatches nothing
    // until independent verification runs (scheduler tests cover that).
    stepPane(executor, 0, {state: "done"});
    expect(classifyPane(client.findPane("bookops-lifecycle", "pane-1")))
      .toEqual({kind: "settled-awaiting-verification", pane: "done"});
  });

  it("preserves the lease for unknown, treats missing panes as suspect until fenced", () => {
    const executor = new ScriptedExecutor();
    const client = herdrClient(executor, {});
    executor.states.push({
      session_id: "s", pane_id: "p", terminal_id: "t", state: "unknown",
      state_change_sequence: 3, pane_revision: 4, pid: 4321,
    });
    expect(classifyPane(client.findPane("s", "p"))).toEqual({kind: "unknown", leasePreserved: true});
    executor.states = [];
    expect(classifyPane(client.findPane("s", "p"))).toEqual({kind: "missing", suspect: true});
  });

  it("adoption requires the exact live process identity; stale snapshots are rejected", () => {
    const executor = new ScriptedExecutor();
    executor.states.push({
      session_id: "s", pane_id: "p", terminal_id: "t", state: "idle",
      state_change_sequence: 7, pane_revision: 9, pid: 4321,
    });
    const probe = (pid: number) => ({
      processStart: (candidate: number) => candidate === pid ? "2026-08-18T00:00:00.000Z" : null,
    });
    // Recorded identity from an earlier observation.
    const recorded = composePaneIdentity(executor.states[0]!, probe(4321))!;
    // Live pane advanced (new revision): the stale recorded identity cannot
    // adopt the live pane.
    stepPane(executor, 0, {pane_revision: 10, state_change_sequence: 8});
    const live = composePaneIdentity(executor.states[0]!, probe(4321))!;
    expect(recorded.stateChangeSequence).not.toBe(live.stateChangeSequence);
    // After a genuine crash, the pid is absent: no identity, no adoption.
    const dead = composePaneIdentity({...executor.states[0]!, pid: 6789}, probe(4321));
    expect(dead).toBeNull();
  });

  it("the lifecycle canary refuses to run without HERDR_ENV and a reviewed session name", () => {
    const executor = new ScriptedExecutor();
    const offline = herdrClient(executor, {});
    expect(() => offline.newPane("anything", ["codex"])).toThrow(/HERDR_ENV/);
    expect(() => assertReviewedNamedSession("", "pane-1")).toThrow(/named HerdR session/);
    // Nothing was started and nothing was sent.
    expect(executor.log).toEqual([]);
    expect(executor.states).toEqual([]);
  });
});
