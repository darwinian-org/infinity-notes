// HerdR client over an injected executor. Snapshot parsing is read-only and
// available offline; control operations (sending input, starting agents)
// require HERDR_ENV=1 so a test or planning session can never mutate a live
// fleet by accident.
import {
  assertSupportedSnapshot,
  type HerdrSnapshot,
} from "./contracts.ts";

export interface HerdrExecutor {
  /** Raw `herdr api snapshot` stdout (or a fake equivalent). */
  snapshot(): string;
  /** Control operation: send text to a pane. */
  sendKeys(paneId: string, text: string): void;
  /** Control operation: open a new pane in a named session. */
  newPane(sessionId: string, command: string[]): string;
  /** Authoritative OS process information for one live pane. */
  processInfo?(paneId: string): string;
}

function processPid(raw: string, paneId: string): number | null {
  try {
    const parsed = JSON.parse(raw) as {result?: {process_info?: {
      pane_id?: unknown; foreground_processes?: Array<{pid?: unknown}>;
    }}};
    const info = parsed.result?.process_info;
    if (info?.pane_id !== paneId || !Array.isArray(info.foreground_processes)) return null;
    const pids = info.foreground_processes.map((process) => process.pid)
      .filter((pid): pid is number => typeof pid === "number" && pid > 0);
    return pids.length === 1 ? pids[0]! : null;
  } catch {
    return null;
  }
}

export class HerdrOfflineError extends Error {
  constructor(operation: string) {
    super(`herdr control operation '${operation}' requires HERDR_ENV=1; offline planning cannot mutate a live fleet`);
    this.name = "HerdrOfflineError";
  }
}

export function parseSnapshot(raw: string): HerdrSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`herdr snapshot is not valid JSON: ${(error as Error).message}`);
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("herdr snapshot must be a JSON object");
  }

  // The live CLI wraps the snapshot as {id, result: {snapshot: {...}}};
  // unwrapped snapshots are accepted directly for test fixtures.
  let envelope = parsed as Record<string, unknown>;
  if (envelope.result !== undefined && typeof envelope.result === "object" && envelope.result !== null) {
    const inner = envelope.result as Record<string, unknown>;
    if (inner.snapshot !== undefined && typeof inner.snapshot === "object") {
      envelope = inner.snapshot as Record<string, unknown>;
    }
  }

  // Field-name mapping from the live 0.8.0 wire format:
  //   version -> server_version, agent_status -> state, revision -> pane_revision
  const rawPanes = Array.isArray(envelope.panes) ? envelope.panes as Record<string, unknown>[] : [];
  const panes = rawPanes.map((pane) => ({
    session_id: typeof pane.session_id === "string" ? pane.session_id
      : typeof pane.workspace_id === "string" ? pane.workspace_id : "",
    pane_id: typeof pane.pane_id === "string" ? pane.pane_id : "",
    terminal_id: typeof pane.terminal_id === "string" ? pane.terminal_id : "",
    state: (typeof pane.agent_status === "string" ? pane.agent_status
      : typeof pane.state === "string" ? pane.state : "unknown") as HerdrPane["state"],
    state_change_sequence: typeof pane.state_change_sequence === "number" ? pane.state_change_sequence : 0,
    pane_revision: typeof pane.revision === "number" ? pane.revision
      : typeof pane.pane_revision === "number" ? pane.pane_revision : 0,
    pid: typeof pane.pid === "number" ? pane.pid : null,
  }));

  const snapshot: HerdrSnapshot = {
    server_version: typeof envelope.server_version === "string" ? envelope.server_version
      : typeof envelope.version === "string" ? envelope.version : "",
    protocol: typeof envelope.protocol === "number" ? envelope.protocol : 0,
    schema: typeof envelope.schema === "number" ? envelope.schema
      : typeof envelope.schema_version === "number" ? envelope.schema_version : 1,
    panes,
  };
  assertSupportedSnapshot(snapshot);
  return snapshot;
}

export function herdrClient(executor: HerdrExecutor, env: NodeJS.ProcessEnv) {
  const control = (operation: string) => {
    if (env.HERDR_ENV !== "1") throw new HerdrOfflineError(operation);
  };
  return {
    snapshot(): HerdrSnapshot {
      return parseSnapshot(executor.snapshot());
    },
    findPane(sessionId: string, paneId: string) {
      return this.snapshot().panes.find((pane) =>
        pane.session_id === sessionId && pane.pane_id === paneId);
    },
    findPaneById(paneId: string) {
      return this.snapshot().panes.find((pane) => pane.pane_id === paneId);
    },
    findLivePaneById(paneId: string) {
      const pane = this.snapshot().panes.find((candidate) => candidate.pane_id === paneId);
      if (!pane || pane.state === "unknown") return undefined;
      if (typeof pane.pid === "number" && pane.pid > 0) return pane;
      if (!executor.processInfo) return pane;
      const pid = processPid(executor.processInfo(paneId), paneId);
      return pid === null ? undefined : {...pane, pid};
    },
    sendKeys(paneId: string, text: string): void {
      control("send-keys");
      executor.sendKeys(paneId, text);
    },
    newPane(sessionId: string, command: string[]): string {
      control("new-pane");
      return executor.newPane(sessionId, command);
    },
  };
}
