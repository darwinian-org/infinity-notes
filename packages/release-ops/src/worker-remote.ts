// ABOUTME: The Worker-backed ReleaseRemote — every release operation as a token-gated call to /api/releases/*.
// ABOUTME: The operator machine has no write path to R2; this adapter is how the chain reaches production, and it verifies every digest the Worker returns.
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import type { ReleaseRemote, WorkerLock } from "./client.ts";

const sha256 = (input: string) => createHash("sha256").update(input, "utf8").digest("hex");
const RELEASE_ID = "[a-z0-9][a-z0-9-]{0,127}";
const KIND = "release/[a-z-]+";
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** A record key is `<root>/_private/releases/<id>/<kind>.json`; anything else is not a record. */
export function parseRecordKey(releasesRoot: string, key: string): {releaseId: string; kind: string} | null {
  const match = new RegExp(`^${escape(releasesRoot)}/_private/releases/(${RELEASE_ID})/(${KIND})\\.json$`).exec(key);
  return match ? {releaseId: match[1]!, kind: match[2]!} : null;
}

export interface WorkerRemoteOptions {
  baseUrl: string;
  releasesRoot: string;
  pointerKey: string;
  /** Path to a mode-0600 file holding the release token; never passed on argv. */
  tokenFile: string;
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
  retryDelayMs?: number;
}

export class WorkerRemote implements ReleaseRemote {
  private readonly baseUrl: string;
  private readonly releasesRoot: string;
  private readonly pointerKey: string;
  private readonly lockKey: string;
  private readonly token: string;
  private readonly fetchImpl: (url: string, init?: RequestInit) => Promise<Response>;
  private readonly retryDelayMs: number;

  constructor(options: WorkerRemoteOptions) {
    let mode: number;
    try {
      mode = statSync(options.tokenFile).mode & 0o777;
    } catch {
      throw new Error(`release token file is missing or unreadable: ${options.tokenFile}`);
    }
    if ((mode & 0o077) !== 0) {
      throw new Error(`release token file must be mode 0600, found ${mode.toString(8)}`);
    }
    this.token = readFileSync(options.tokenFile, "utf8").trim();
    if (this.token.length === 0) throw new Error("release token file is empty");
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.releasesRoot = options.releasesRoot;
    this.pointerKey = options.pointerKey;
    this.lockKey = `${options.releasesRoot}/_private/active-release.lock.json`;
    this.fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init));
    this.retryDelayMs = options.retryDelayMs ?? 1000;
  }

  /**
   * Every route is safe to repeat: reads are pure, uploads and records are
   * content-addressed, and the lock answers a repeated acquisition by the
   * same release as held. A thrown network error is therefore retried with
   * doubling delays (1, 2, 4, 8 seconds by default) so a short outage passes;
   * an HTTP status is the Worker's answer and is returned as is.
   */
  private async call(path: string, init: RequestInit = {}): Promise<Response> {
    const request = {
      ...init,
      headers: {
        "content-type": "application/json",
        "x-infinity-notes-release-token": this.token,
        ...(init.headers as Record<string, string> | undefined),
      },
    };
    const attempts = 5;
    let lastError: unknown;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        return await this.fetchImpl(`${this.baseUrl}${path}`, request);
      } catch (error) {
        lastError = error;
        if (attempt < attempts - 1 && this.retryDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs * 2 ** attempt));
      }
    }
    throw lastError;
  }

  private static async refuse(response: Response, what: string): Promise<never> {
    let detail = "";
    try { detail = JSON.stringify(await response.json()); } catch { /* body is not JSON */ }
    throw new Error(`${what}: Worker responded ${response.status} ${detail}`);
  }

  async putIfAbsent(key: string, body: string): Promise<boolean> {
    const ref = parseRecordKey(this.releasesRoot, key);
    if (!ref) throw new Error(`not a release record key: ${key}`);
    const query = ref.kind === "release/pre-chain" ? "?backfill=1" : "";
    const response = await this.call(`/api/releases/record${query}`, {method: "POST", body: JSON.stringify({record: JSON.parse(body)})});
    if (response.status === 409) {
      // A conflict means "exists" only when a record is actually there; the
      // Worker also answers 409 when the lock does not admit this record.
      if ((await this.get(key)) !== null) return false;
      return WorkerRemote.refuse(response, `record ${ref.kind} for ${ref.releaseId} refused`);
    }
    if (response.status !== 200) return WorkerRemote.refuse(response, `record ${ref.kind} for ${ref.releaseId}`);
    const reply = (await response.json()) as {created: boolean; record_sha256: string};
    // The Worker re-serializes the record; its digest must equal ours or the
    // bytes it stored are not the bytes we hashed.
    if (reply.record_sha256 !== sha256(body)) {
      throw new Error(`record digest mismatch for ${ref.releaseId} ${ref.kind}: stored bytes differ from the posted record`);
    }
    return reply.created;
  }

  async get(key: string): Promise<string | null> {
    if (key === this.lockKey) {
      const response = await this.call("/api/releases/lock");
      if (response.status !== 200) return WorkerRemote.refuse(response, "lock read");
      const reply = (await response.json()) as {lock: unknown};
      return reply.lock ? JSON.stringify(reply.lock) : null;
    }
    if (key === this.pointerKey) {
      const active = await this.getWithEtag(key);
      return active ? active.body : null;
    }
    const ref = parseRecordKey(this.releasesRoot, key);
    if (!ref) throw new Error(`not a readable release key: ${key}`);
    const response = await this.call(`/api/releases/record/${ref.releaseId}/${ref.kind}`);
    if (response.status === 404) return null;
    if (response.status !== 200) return WorkerRemote.refuse(response, `record read ${ref.kind} for ${ref.releaseId}`);
    const text = await response.text();
    if (response.headers.get("x-record-sha256") !== sha256(text)) {
      throw new Error(`record digest mismatch on read for ${ref.releaseId} ${ref.kind}`);
    }
    return text;
  }

  async getWithEtag(key: string): Promise<{body: string; etag: string} | null> {
    if (key !== this.pointerKey) {
      const body = await this.get(key);
      return body === null ? null : {body, etag: sha256(body)};
    }
    const response = await this.call("/api/releases/active");
    if (response.status === 404 || response.status === 503) return null;
    if (response.status !== 200) return WorkerRemote.refuse(response, "pointer read");
    const etag = response.headers.get("x-infinity-notes-release-pointer-etag") ?? "";
    return {body: await response.text(), etag};
  }

  async inventory(prefix: string): Promise<Array<{key: string; bytes: number; sha256: string}>> {
    const clean = prefix.replace(/\/+$/, "");
    const response = await this.call(`/api/releases/inventory?prefix=${encodeURIComponent(clean)}`);
    if (response.status !== 200) return WorkerRemote.refuse(response, `inventory ${clean}`);
    return ((await response.json()) as {entries: Array<{key: string; bytes: number; sha256: string}>}).entries;
  }

  /** The live merged catalog the new layer's served-catalog artifact extends. */
  async activeCatalogBooks(): Promise<Array<Record<string, unknown>>> {
    const response = await this.call("/api/books");
    if (response.status !== 200) return WorkerRemote.refuse(response, "catalog read");
    const catalog = (await response.json()) as {books?: Array<Record<string, unknown>>} | Array<Record<string, unknown>>;
    const books = Array.isArray(catalog) ? catalog : catalog.books ?? [];
    return books;
  }

  /** The ids in the live catalog, from the public books route. */
  async activeCatalogIds(): Promise<string[]> {
    const books = await this.activeCatalogBooks();
    return books.map((book) => String((book as {id: string}).id));
  }

  async listKeys(prefix: string): Promise<string[]> {
    return (await this.inventory(prefix)).map((entry) => entry.key).sort();
  }

  async upload(plan: {upload_plan: unknown; plan_sha256: string}, files: Array<{key: string; bytes: Uint8Array}>): Promise<{uploaded: number; remaining: number}> {
    const uploadPlan = plan.upload_plan as {bookIds?: unknown};
    const bookId = Array.isArray(uploadPlan.bookIds) ? String(uploadPlan.bookIds[0]) : "";
    if (!bookId) throw new Error("upload plan names no book");
    const body = {
      plan: {...(plan.upload_plan as Record<string, unknown>), status: "planned", planSha256: plan.plan_sha256},
      files: files.map((file) => ({key: file.key, content_base64: Buffer.from(file.bytes).toString("base64")})),
    };
    const response = await this.call(`/api/releases/upload/${bookId}`, {method: "POST", body: JSON.stringify(body)});
    if (response.status !== 200) return WorkerRemote.refuse(response, `upload ${bookId}`);
    const reply = (await response.json()) as {uploaded: number; remaining: number};
    return {uploaded: reply.uploaded, remaining: reply.remaining};
  }

  async acquireLock(lock: WorkerLock): Promise<boolean> {
    const response = await this.call("/api/releases/lock/acquire", {method: "POST", body: JSON.stringify(lock)});
    if (response.status === 200) return true;
    if (response.status === 409) return false;
    return WorkerRemote.refuse(response, "lock acquire");
  }

  async releaseLock(lock: WorkerLock, closure: {disposition: string; plan_sha256: string}): Promise<boolean> {
    const response = await this.call("/api/releases/lock/release", {method: "POST", body: JSON.stringify({lock, closure})});
    if (response.status === 200) return true;
    if (response.status === 409) return false;
    return WorkerRemote.refuse(response, "lock release");
  }

  async activate(pointer: unknown, lock: WorkerLock): Promise<{etag: string}> {
    const response = await this.call("/api/releases/activate", {method: "POST", body: JSON.stringify({pointer, lock})});
    if (response.status !== 200) return WorkerRemote.refuse(response, "activate");
    const active = await this.getWithEtag(this.pointerKey);
    if (!active) throw new Error("pointer unreadable after activation");
    return {etag: active.etag};
  }

  async restorePointer(previousPointer: string, lock: WorkerLock): Promise<{etag: string}> {
    const response = await this.call("/api/releases/rollback", {method: "POST", body: JSON.stringify({pointer: JSON.parse(previousPointer), lock})});
    if (response.status !== 200) return WorkerRemote.refuse(response, "rollback");
    return {etag: ((await response.json()) as {etag: string}).etag};
  }

  async compareAndSwapPointer(): Promise<boolean> {
    throw new Error("the Worker remote does not expose a raw pointer swap; use acquireLock, releaseLock, activate, or restorePointer");
  }
}
