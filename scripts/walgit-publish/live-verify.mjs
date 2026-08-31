import {createHash} from "node:crypto";
import {lstatSync, readFileSync, realpathSync} from "node:fs";
import {resolve} from "node:path";

async function json(fetchImpl, url, options) {
  const response = await fetchImpl(url, options);
  if (!response.ok) throw new Error(`live verification HTTP ${response.status}: ${new URL(url).pathname}`);
  return response.json();
}

export async function verifyLiveSurfaces({baseUrl, slug, fetchImpl = fetch}) {
  const base = baseUrl.replace(/\/$/u, "");
  const catalog = await json(fetchImpl, `${base}/api/books`);
  const books = Array.isArray(catalog) ? catalog : catalog.books;
  if (!Array.isArray(books) || !books.some((book) => book?.id === slug)) {
    throw new Error(`live catalog does not contain ${slug}`);
  }
  const note = await json(fetchImpl, `${base}/api/books/${encodeURIComponent(slug)}/note/Welcome`);
  if (!note || typeof note !== "object") throw new Error("live reading route returned no note");
  const previews = await json(fetchImpl, `${base}/api/books/${encodeURIComponent(slug)}/previews`);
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
  if (!(await chat.text()).trim()) throw new Error("live chat response stream is empty");
  return {status: "passed", checks: ["catalog", "reading", "previews", "chat"]};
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
