import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {isAbsolute} from "node:path";
import {assertReviewedNamedSession} from "./identity.ts";
import type {HerdrExecutor} from "./client.ts";

type Runner = (args: string[]) => string;
type Sleeper = (milliseconds: number) => void;

const defaultSleep: Sleeper = (milliseconds) => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
};

export function boundedHerdrAgentName(value: string): string {
  let normalized = value.toLowerCase().replace(/[^a-z0-9_-]+/gu, "-")
    .replace(/^-+/u, "").replace(/-+$/u, "");
  if (!/^[a-z]/u.test(normalized)) normalized = `agent-${normalized}`;
  if (normalized.length <= 32) return normalized;
  const digest = createHash("sha256").update(value).digest("hex").slice(0, 8);
  const prefix = normalized.slice(0, 23).replace(/[-_]+$/u, "") || "agent";
  return `${prefix}-${digest}`;
}

export function assignmentAgentName(presentationId: string, targetMilestone: string, attemptId: string): string {
  return boundedHerdrAgentName(`${presentationId}-${targetMilestone}-${attemptId}`);
}

function responsePaneId(raw: string): string {
  const parsed = JSON.parse(raw) as {result?: {pane_id?: string; pane?: {pane_id?: string}}};
  const paneId = parsed.result?.pane_id ?? parsed.result?.pane?.pane_id;
  if (!paneId) throw new Error("HerdR pane split returned no pane identity");
  return paneId;
}

export function shellHerdrExecutor({run, sleep = defaultSleep, cwd, sessionName}: {
  run?: Runner; sleep?: Sleeper; cwd: string; sessionName: string;
}): HerdrExecutor {
  assertReviewedNamedSession(sessionName, null);
  const execute: Runner = run ?? ((args) => execFileSync("herdr", args, {cwd, encoding: "utf8"}));
  const prefix = ["--session", sessionName];
  return {
    snapshot: () => execute([...prefix, "api", "snapshot"]),
    processInfo: (paneId) => execute([...prefix, "pane", "process-info", "--pane", paneId]),
    sendKeys(paneId, text) {
      execute([...prefix, "agent", "prompt", paneId, text]);
    },
    newPane(parentPaneId, command) {
      assertReviewedNamedSession(sessionName, parentPaneId);
      const requestedName = command[0];
      if (!requestedName) throw new Error("HerdR agent dispatch requires an explicit reviewed agent name");
      const writableRoot = command[1];
      if (!writableRoot || !isAbsolute(writableRoot)) {
        throw new Error("HerdR agent dispatch requires an absolute reviewed writable root");
      }
      const name = boundedHerdrAgentName(requestedName);
      const paneId = responsePaneId(execute([...prefix, "pane", "split", "--pane", parentPaneId,
        "--direction", "right", "--cwd", cwd, "--no-focus"]));
      const startArgs = [...prefix, "agent", "start", name, "--kind", "codex", "--pane", paneId,
        "--", "--ask-for-approval", "never", "--add-dir", writableRoot];
      for (let attempt = 0; ; attempt += 1) {
        try {
          execute(startArgs);
          break;
        } catch (error) {
          if (attempt >= 99 || !/agent_pane_busy|not an available shell/iu.test((error as Error).message)) throw error;
          sleep(50);
        }
      }
      return paneId;
    },
  };
}

export function dispatchHerdrAssignments({client, reviewedSessionName, parentPaneId, assignments}: {
  client: {newPane(parent: string, command: string[]): string; sendKeys(pane: string, text: string): void};
  reviewedSessionName: string;
  parentPaneId: string;
  assignments: Array<{name: string; prompt: string; writableRoot: string}>;
}): Array<{name: string; paneId: string}> {
  assertReviewedNamedSession(reviewedSessionName, parentPaneId);
  const dispatched: Array<{name: string; paneId: string}> = [];
  for (const assignment of assignments) {
    const paneId = client.newPane(parentPaneId, [assignment.name, assignment.writableRoot]);
    client.sendKeys(paneId, assignment.prompt);
    dispatched.push({name: assignment.name, paneId});
  }
  return dispatched;
}
