import {execFileSync} from "node:child_process";
import {assertReviewedNamedSession} from "./identity.ts";
import type {HerdrExecutor} from "./client.ts";

type Runner = (args: string[]) => string;

function responsePaneId(raw: string): string {
  const parsed = JSON.parse(raw) as {result?: {pane_id?: string; pane?: {pane_id?: string}}};
  const paneId = parsed.result?.pane_id ?? parsed.result?.pane?.pane_id;
  if (!paneId) throw new Error("HerdR pane split returned no pane identity");
  return paneId;
}

export function shellHerdrExecutor({run, cwd, sessionName}: {run?: Runner; cwd: string; sessionName: string}): HerdrExecutor {
  assertReviewedNamedSession(sessionName, null);
  const execute: Runner = run ?? ((args) => execFileSync("herdr", args, {cwd, encoding: "utf8"}));
  const prefix = ["--session", sessionName];
  return {
    snapshot: () => execute([...prefix, "api", "snapshot"]),
    sendKeys(paneId, text) {
      execute([...prefix, "agent", "prompt", paneId, text]);
    },
    newPane(parentPaneId, command) {
      assertReviewedNamedSession(sessionName, parentPaneId);
      const name = command[0];
      if (!name) throw new Error("HerdR agent dispatch requires an explicit reviewed agent name");
      const paneId = responsePaneId(execute([...prefix, "pane", "split", "--pane", parentPaneId,
        "--direction", "right", "--cwd", cwd, "--no-focus"]));
      execute([...prefix, "agent", "start", name, "--kind", "codex", "--pane", paneId,
        "--", "--ask-for-approval", "never"]);
      return paneId;
    },
  };
}

export function dispatchHerdrAssignments({client, reviewedSessionName, parentPaneId, assignments}: {
  client: {newPane(parent: string, command: string[]): string; sendKeys(pane: string, text: string): void};
  reviewedSessionName: string;
  parentPaneId: string;
  assignments: Array<{name: string; prompt: string}>;
}): Array<{name: string; paneId: string}> {
  assertReviewedNamedSession(reviewedSessionName, parentPaneId);
  const dispatched: Array<{name: string; paneId: string}> = [];
  for (const assignment of assignments) {
    const paneId = client.newPane(parentPaneId, [assignment.name]);
    client.sendKeys(paneId, assignment.prompt);
    dispatched.push({name: assignment.name, paneId});
  }
  return dispatched;
}
