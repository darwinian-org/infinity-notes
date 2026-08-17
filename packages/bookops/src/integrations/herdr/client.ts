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
  const snapshot = parsed as Partial<HerdrSnapshot>;
  if (typeof snapshot.server_version !== "string"
    || typeof snapshot.protocol !== "number"
    || typeof snapshot.schema !== "number"
    || !Array.isArray(snapshot.panes)) {
    throw new Error("herdr snapshot is missing required fields");
  }
  const value = snapshot as HerdrSnapshot;
  assertSupportedSnapshot(value);
  return value;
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
