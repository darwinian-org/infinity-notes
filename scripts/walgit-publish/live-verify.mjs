import {createHash} from "node:crypto";
import {lstatSync, readFileSync, realpathSync} from "node:fs";
import {resolve} from "node:path";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

// Each probed body is digested, never kept: the matrix binds what the live
// surfaces served without carrying any prose into a record.
async function probe(fetchImpl, url, checks, name) {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`live verification HTTP ${response.status}: ${new URL(url).pathname}`);
  const text = await response.text();
  checks.push({name, path: new URL(url).pathname, sha256: sha256(text)});
  return JSON.parse(text);
}

export async function verifyLiveSurfaces({baseUrl, slug, fetchImpl = fetch}) {
  const base = baseUrl.replace(/\/$/u, "");
  const checks = [];
  const catalog = await probe(fetchImpl, `${base}/api/books`, checks, "catalog");
  const books = Array.isArray(catalog) ? catalog : catalog.books;
  if (!Array.isArray(books) || !books.some((book) => book?.id === slug)) {
    throw new Error(`live catalog does not contain ${slug}`);
  }
  const note = await probe(fetchImpl, `${base}/api/books/${encodeURIComponent(slug)}/note/Welcome`, checks, "reading");
  if (!note || typeof note !== "object") throw new Error("live reading route returned no note");
  const previews = await probe(fetchImpl, `${base}/api/books/${encodeURIComponent(slug)}/previews`, checks, "previews");
  if (!Array.isArray(previews) || previews.length === 0) throw new Error("live search substrate returned no previews");
  const chat = await fetchImpl(`${base}/api/books/${encodeURIComponent(slug)}/chat`, {
    method: "POST",
    headers: {"content-type": "application/json"},
    body: JSON.stringify({messages: [{
      id: "live-verification",
      role: "user",
      parts: [{type: "text", text: "Summarize the book in one sentence."}],
    }]}),
  });
  if (!chat.ok) {
    throw new Error(`live verification HTTP ${chat.status}: /api/books/${encodeURIComponent(slug)}/chat`);
  }
  if (chat.headers.get("x-vercel-ai-ui-message-stream") !== "v1") {
    throw new Error("live chat response is not an AI UI message stream");
  }
  const chatText = await chat.text();
  if (!chatText.trim()) throw new Error("live chat response stream is empty");
  const chatResponseSha256 = sha256(chatText);
  checks.push({name: "chat", path: `/api/books/${encodeURIComponent(slug)}/chat`, sha256: chatResponseSha256});
  const liveMatrixSha256 = sha256(JSON.stringify({schema_version: 1, slug, checks}));
  return {status: "passed", checks, liveMatrixSha256, chatResponseSha256};
}

export function verifyLiveEvidenceFile({path, releaseId}) {
  const lexical = resolve(path);
  const stats = lstatSync(lexical, {throwIfNoEntry: false});
  if (!stats?.isFile() || stats.isSymbolicLink()) {
    throw new Error("live evidence must be a canonical regular file");
  }
  const bytes = readFileSync(realpathSync(lexical));
  const evidence = JSON.parse(bytes.toString("utf8"));
  if (
    evidence?.schema_version !== 1
    || evidence.release_id !== releaseId
    || evidence.browser?.status !== "passed"
    || evidence.mobile?.status !== "passed"
  ) throw new Error("live evidence identity or browser/mobile status is invalid");
  return {sha256: createHash("sha256").update(bytes).digest("hex")};
}
