// Composite process identity for HerdR panes. A snapshot state alone can
// never establish that a pane's process exited or is adoptable; adoption
// requires the exact live process identity.
export interface PaneIdentity {
  herdrVersion: "0.8.0";
  herdrProtocol: 19;
  herdrSchema: 1;
  agentSessionId: string;
  paneId: string;
  terminalId: string;
  stateChangeSequence: number;
  paneRevision: number;
  pid: number;
  processStartedAt: string;
}

export interface ProcessStartProbe {
  /** OS-level start time for a pid, or null when the process is absent. */
  processStart(pid: number): string | null;
}

import type { HerdrPane } from "./contracts.ts";

// Compose the exact identity of a pane's live process. Panes without a pid
// have no composable identity and can never be adopted.
export function composePaneIdentity(
  pane: HerdrPane,
  probe: ProcessStartProbe,
): PaneIdentity | null {
  if (typeof pane.pid !== "number" || pane.pid <= 0) return null;
  const startedAt = probe.processStart(pane.pid);
  if (startedAt === null) return null;
  return {
    herdrVersion: "0.8.0",
    herdrProtocol: 19,
    herdrSchema: 1,
    agentSessionId: pane.session_id,
    paneId: pane.pane_id,
    terminalId: pane.terminal_id,
    stateChangeSequence: pane.state_change_sequence,
    paneRevision: pane.pane_revision,
    pid: pane.pid,
    processStartedAt: startedAt,
  };
}

export function samePaneIdentity(left: PaneIdentity, right: PaneIdentity): boolean {
  return left.agentSessionId === right.agentSessionId
    && left.paneId === right.paneId
    && left.terminalId === right.terminalId
    && left.stateChangeSequence === right.stateChangeSequence
    && left.paneRevision === right.paneRevision
    && left.pid === right.pid
    && left.processStartedAt === right.processStartedAt;
}

// Verified Codex launch arguments. workspace-write covers the repository;
// the prompt and lease constrain legitimate writes to one canonical book
// root — an explicit cooperative boundary, not an OS sandbox claim.
export function codexLaunchArguments({
  repositoryRoot, promptText,
}: {
  repositoryRoot: string;
  promptText: string;
}): string[] {
  return [
    "codex",
    "exec",
    "--model", "gpt-5.6-sol",
    "--config", `reasoning_effort="medium"`,
    "--sandbox", "workspace-write",
    "--ask-for-approval", "never",
    "--cd", repositoryRoot,
    promptText,
  ];
}

// An operator-reviewed named session and pane identity are required before
// starting an agent; identity is never inferred from sidebar order, pane
// position, or prose.
export function assertReviewedNamedSession(sessionId: string, paneId: string | null): void {
  if (!sessionId || sessionId.trim().length === 0) {
    throw new Error("starting an agent requires an operator-reviewed named HerdR session");
  }
  if (paneId !== null && (!paneId || paneId.trim().length === 0)) {
    throw new Error("a reviewed pane identity is required; never infer identity from pane position or prose");
  }
}
