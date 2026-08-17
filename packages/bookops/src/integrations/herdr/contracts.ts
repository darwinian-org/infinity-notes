// HerdR contract: the supported version/protocol/schema tuple and the
// snapshot shapes. An unsupported tuple is refused rather than guessed.
export const HERDR_SUPPORTED = {
  version: "0.8.0",
  protocol: 19,
  schema: 1,
} as const;

export type PaneState =
  | "working"
  | "idle"
  | "done"
  | "blocked"
  | "unknown";

export interface HerdrPane {
  session_id: string;
  pane_id: string;
  terminal_id: string;
  state: PaneState;
  state_change_sequence: number;
  pane_revision: number;
  pid: number | null;
}

export interface HerdrSnapshot {
  server_version: string;
  protocol: number;
  schema: number;
  panes: HerdrPane[];
}

export function assertSupportedSnapshot(snapshot: HerdrSnapshot): void {
  if (snapshot.server_version !== HERDR_SUPPORTED.version) {
    throw new Error(
      `unsupported herdr version ${snapshot.server_version}; ${HERDR_SUPPORTED.version} is required`,
    );
  }
  if (snapshot.protocol !== HERDR_SUPPORTED.protocol) {
    throw new Error(
      `unsupported herdr protocol ${snapshot.protocol}; ${HERDR_SUPPORTED.protocol} is required`,
    );
  }
  if (snapshot.schema !== HERDR_SUPPORTED.schema) {
    throw new Error(
      `unsupported herdr schema ${snapshot.schema}; ${HERDR_SUPPORTED.schema} is required`,
    );
  }
}

// Agent activity semantics: HerdR states map onto scheduling decisions.
// idle and done are never terminal editorial claims — they are
// settled-awaiting-verification.
export type AgentStatus =
  | {kind: "working"}
  | {kind: "settled-awaiting-verification"; pane: PaneState}
  | {kind: "blocked"}
  | {kind: "unknown"; leasePreserved: true}
  | {kind: "missing"; suspect: true}
  | {kind: "stalled"; sinceSequence: number};

export function classifyPane(pane: HerdrPane | undefined): AgentStatus {
  if (pane === undefined) {
    return {kind: "missing", suspect: true};
  }
  switch (pane.state) {
    case "working":
      return {kind: "working"};
    case "idle":
    case "done":
      return {kind: "settled-awaiting-verification", pane: pane.state};
    case "blocked":
      return {kind: "blocked"};
    case "unknown":
      return {kind: "unknown", leasePreserved: true};
  }
}

// A prompt stall: the pane's state-change sequence is unchanged across
// consecutive observations of a working pane.
export function detectStall(
  previous: {state_change_sequence: number; state: PaneState} | null,
  current: HerdrPane,
): boolean {
  if (previous === null) return false;
  return previous.state === "working"
    && current.state === "working"
    && previous.state_change_sequence === current.state_change_sequence;
}
