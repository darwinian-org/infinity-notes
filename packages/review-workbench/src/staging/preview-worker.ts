export interface PreviewWorkerEnv {
  PREVIEW_EXPIRES_AT: string;
  SNAPSHOT_ID: string;
  ASSETS: {fetch(request: Request): Promise<Response>};
}

const noStore = {"cache-control": "no-store", "x-content-type-options": "nosniff"};

interface SnapshotFile {path: string; content_base64: string}
interface PreviewSnapshot {book_id: string; files: SnapshotFile[]}

const bytes = (file: SnapshotFile): Uint8Array => Uint8Array.from(atob(file.content_base64), (character) => character.charCodeAt(0));
const text = (file: SnapshotFile): string => new TextDecoder().decode(bytes(file));
const json = (file: SnapshotFile): unknown => JSON.parse(text(file));
const bySuffix = (snapshot: PreviewSnapshot, suffix: string): SnapshotFile | undefined =>
  snapshot.files.find((file) => file.path.endsWith(suffix));

async function loadSnapshot(request: Request, env: PreviewWorkerEnv): Promise<PreviewSnapshot | null> {
  const response = await env.ASSETS.fetch(new Request(new URL("/__review/snapshot.json", request.url)));
  if (!response.ok) return null;
  const snapshot = await response.json() as PreviewSnapshot;
  return typeof snapshot.book_id === "string" && Array.isArray(snapshot.files) ? snapshot : null;
}

const jsonResponse = (value: unknown, status = 200): Response => Response.json(value, {status, headers: noStore});

async function previewApi(request: Request, env: PreviewWorkerEnv): Promise<Response> {
  const snapshot = await loadSnapshot(request, env);
  if (!snapshot) return jsonResponse({error: {message: "preview snapshot unavailable"}}, 503);
  const url = new URL(request.url), path = url.pathname;
  if (path === "/api/health") return jsonResponse({status: "ok", chat: {ready: false, reason: "preview-only"}});
  if (path === "/api/books") {
    const catalog = bySuffix(snapshot, "/_catalog.json");
    return catalog ? jsonResponse(json(catalog)) : jsonResponse({books: []});
  }
  const prefix = `/api/books/${encodeURIComponent(snapshot.book_id)}`;
  if (!path.startsWith(prefix)) return jsonResponse({error: {message: "unknown book"}}, 404);
  if (path === `${prefix}/chat`) return jsonResponse({error: {message: "chat is unavailable in review preview"}}, 503);
  const previewsFile = bySuffix(snapshot, `/${snapshot.book_id}/_previews.json`);
  if (path === `${prefix}/previews`) return previewsFile ? jsonResponse(json(previewsFile)) : jsonResponse({error: {message: "unknown book"}}, 404);
  if (path === `${prefix}/concepts`) {
    const previews = previewsFile ? json(previewsFile) : null;
    return Array.isArray(previews) ? jsonResponse(previews.filter((preview) =>
      preview && typeof preview === "object" && (preview as {type?: unknown}).type === "concept"))
      : jsonResponse({error: {message: "unknown book"}}, 404);
  }
  if (path.startsWith(`${prefix}/note/`)) {
    let notePath: string;
    try { notePath = decodeURIComponent(path.slice(`${prefix}/note/`.length)); }
    catch { return jsonResponse({error: {message: "invalid note path"}}, 400); }
    if (!notePath || notePath.includes("..") || notePath.includes("\\")) return jsonResponse({error: {message: "invalid note path"}}, 400);
    const note = bySuffix(snapshot, `/${snapshot.book_id}/_notes/${notePath}.json`);
    return note ? jsonResponse(json(note)) : jsonResponse({error: {message: "unknown note"}}, 404);
  }
  if (path.startsWith(`${prefix}/assets/`)) {
    let assetPath: string;
    try { assetPath = decodeURIComponent(path.slice(`${prefix}/assets/`.length)); }
    catch { return jsonResponse({error: {message: "invalid asset path"}}, 400); }
    if (!assetPath || assetPath.includes("..") || assetPath.includes("\\")) return jsonResponse({error: {message: "invalid asset path"}}, 400);
    const asset = bySuffix(snapshot, `/${snapshot.book_id}/assets/${assetPath}`);
    const manifestFile = bySuffix(snapshot, `/${snapshot.book_id}/_asset-manifest.json`);
    const manifest = manifestFile ? json(manifestFile) as {files?: Array<{path?: unknown; mime?: unknown}>} : null;
    const mime = manifest?.files?.find((file) => file.path === assetPath)?.mime;
    if (!asset) return jsonResponse({error: {message: "unknown asset"}}, 404);
    const assetBytes = bytes(asset);
    const body = assetBytes.buffer.slice(assetBytes.byteOffset, assetBytes.byteOffset + assetBytes.byteLength) as ArrayBuffer;
    return new Response(body, {headers: {...noStore,
      "content-type": typeof mime === "string" ? mime : "application/octet-stream"}});
  }
  return jsonResponse({error: {message: "unknown preview route"}}, 404);
}

export async function handlePreviewRequest(request: Request, env: PreviewWorkerEnv,
  now: () => Date = () => new Date()): Promise<Response> {
  const expires = Date.parse(env.PREVIEW_EXPIRES_AT);
  if (!Number.isFinite(expires)) return new Response("preview configuration is invalid\n", {status: 500, headers: noStore});
  if (now().getTime() >= expires) return new Response("This BookOps preview has expired.\n", {status: 410, headers: noStore});
  const url = new URL(request.url);
  if (url.pathname === "/__review/status") {
    return Response.json({status: "active", snapshot_id: env.SNAPSHOT_ID,
      expires_at: env.PREVIEW_EXPIRES_AT}, {headers: noStore});
  }
  if (url.pathname.startsWith("/api/")) return previewApi(request, env);
  const asset = await env.ASSETS.fetch(request);
  const headers = new Headers(asset.headers);
  headers.set("cache-control", "no-store");
  headers.set("x-content-type-options", "nosniff");
  return new Response(asset.body, {status: asset.status, statusText: asset.statusText, headers});
}

export default {fetch: (request: Request, env: PreviewWorkerEnv) => handlePreviewRequest(request, env)};
