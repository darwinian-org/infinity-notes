// Process identity inspection behind an injectable interface. The real
// implementation uses the OS process table; tests inject fixtures.
import { execFileSync } from "node:child_process";

export interface ProcessIdentityInput {
  pid: number;
  processStartedAt: string;
}

export interface ProcessInspector {
  /** True when a process with this pid exists AND started at processStartedAt (PID-reuse safe). */
  isAlive(identity: ProcessIdentityInput): boolean;
  host(): string;
}

export function macProcessStartEpoch(pid: number): string | null {
  try {
    const lstart = execFileSync("ps", ["-o", "lstart=", "-p", String(pid)], {encoding: "utf8"}).trim();
    return lstart === "" ? null : new Date(Date.parse(lstart)).toISOString();
  } catch {
    return null;
  }
}

export function osProcessInspector(): ProcessInspector {
  return {
    isAlive({pid, processStartedAt}) {
      if (!Number.isSafeInteger(pid) || pid <= 0) return false;
      try {
        process.kill(pid, 0);
      } catch {
        return false;
      }
      const startedAt = macProcessStartEpoch(pid);
      if (startedAt === null) return false;
      // PID reuse: the current occupant must be the exact process we recorded.
      return Math.abs(Date.parse(startedAt) - Date.parse(processStartedAt)) < 2000;
    },
    host() {
      return require_os().hostname();
    },
  };
}

import { hostname } from "node:os";

function require_os() {
  return {hostname};
}
