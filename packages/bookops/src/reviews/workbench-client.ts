import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {spawn, spawnSync} from "node:child_process";
import {join} from "node:path";
import {runtimeChild} from "../filesystem/paths.ts";

export interface LocalReviewProcessStatus {
  status: "active" | "closed";
  pid: number;
  url: string;
  session_id?: string;
  packet_id?: string;
  closed_at?: string;
  server_cli?: string;
  binding_path?: string;
}

export type ServerSpawn = (args: string[], statusPath: string) => number;

function statusPath(runtimeRoot: string, presentationId: string): string {
  if (!/^[a-z0-9][a-z0-9-]{0,127}$/u.test(presentationId)) throw new Error("review presentation id is invalid");
  return runtimeChild(runtimeRoot, "review-processes", `${presentationId}.json`);
}

export function reviewPortFor(sessionId: string): number {
  if (!/^[a-f0-9]{64}$/u.test(sessionId)) throw new Error("review session id is invalid");
  return 44000 + (Number.parseInt(sessionId.slice(0, 8), 16) % 1000);
}

export function localReviewStatus(runtimeRoot: string, presentationId: string): LocalReviewProcessStatus | null {
  const path = statusPath(runtimeRoot, presentationId);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) as LocalReviewProcessStatus : null;
}

function spawnBundledServer(args: string[], _statusPath: string): number {
  const child = spawn(process.execPath, args, {detached: true, stdio: "ignore", env: {...process.env}});
  child.unref();
  if (!child.pid) throw new Error("review server did not allocate a process id");
  return child.pid;
}

export async function launchLocalReview({repositoryRoot, runtimeRoot, presentationId, sessionId, packetId,
  bindingPath, spawn: launch = spawnBundledServer, timeoutMs = 5000}: {
  repositoryRoot: string; runtimeRoot: string; presentationId: string; sessionId: string; packetId: string;
  bindingPath: string; spawn?: ServerSpawn; timeoutMs?: number;
}): Promise<LocalReviewProcessStatus> {
  const prior = localReviewStatus(runtimeRoot, presentationId);
  if (prior?.status === "active") throw new Error(`review is already active at ${prior.url}`);
  const processDirectory = runtimeChild(runtimeRoot, "review-processes");
  mkdirSync(processDirectory, {recursive: true, mode: 0o700});
  const path = statusPath(runtimeRoot, presentationId);
  const serverCli = join(repositoryRoot, "packages", "review-workbench", "dist-server", "server-cli.js");
  const staticRoot = join(repositoryRoot, "packages", "review-workbench", "dist");
  if (!existsSync(serverCli) || !existsSync(staticRoot)) {
    throw new Error("review workbench is not built; run its UI and server builds first");
  }
  const args = [serverCli, "--binding", bindingPath, "--static-root", staticRoot,
    "--status-file", path, "--port", String(reviewPortFor(sessionId))];
  if (prior?.status === "closed" && existsSync(path)) rmSync(path);
  launch(args, path);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() <= deadline) {
    const status = localReviewStatus(runtimeRoot, presentationId);
    if (status?.status === "active") {
      if (status.session_id && status.session_id !== sessionId) throw new Error("review server session identity mismatch");
      if (status.packet_id && status.packet_id !== packetId) throw new Error("review server packet identity mismatch");
      return status;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("review server did not become ready before timeout");
}

export function closeLocalReview(runtimeRoot: string, presentationId: string,
  kill: (pid: number, signal: NodeJS.Signals) => void = process.kill,
  inspect: (pid: number) => {command: string} | null = (pid) => {
    const result = spawnSync("ps", ["-p", String(pid), "-o", "command="], {encoding: "utf8"});
    return result.status === 0 && result.stdout.trim() ? {command: result.stdout.trim()} : null;
  }): {status: "closed"; already_absent: boolean} {
  const path = statusPath(runtimeRoot, presentationId);
  const current = localReviewStatus(runtimeRoot, presentationId);
  if (!current || current.status === "closed") return {status: "closed", already_absent: true};
  const identity = inspect(current.pid);
  if (!identity) {
    writeFileSync(path, `${JSON.stringify({...current, status: "closed", closed_at: new Date().toISOString()}, null, 2)}\n`, {mode: 0o600});
    return {status: "closed", already_absent: true};
  }
  if (!current.server_cli || !current.binding_path || !identity.command.includes(current.server_cli) ||
    !identity.command.includes(current.binding_path)) {
    throw new Error("review process identity does not match the stored server and binding");
  }
  try { kill(current.pid, "SIGTERM"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
  }
  writeFileSync(path, `${JSON.stringify({...current, status: "closed", closed_at: new Date().toISOString()}, null, 2)}\n`,
    {mode: 0o600});
  return {status: "closed", already_absent: false};
}
