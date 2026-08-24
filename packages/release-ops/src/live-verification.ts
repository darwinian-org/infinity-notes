import {createHash} from "node:crypto";

const sha256 = (value: string | Uint8Array): string => createHash("sha256").update(value).digest("hex");
const SHA256 = /^[a-f0-9]{64}$/;

export interface LiveObservation {
  category: "worker" | "frontend" | "asset" | "chat";
  url: string;
  method: "GET" | "POST";
  status: number;
  contentType: string | null;
  bytes: number;
  bodySha256: string;
  screenshotSha256?: string;
}

export interface LiveVerificationInput {
  workerUrl: string;
  frontendUrl: string;
  bookId: string;
  shelfLabel: string;
  representativeRoutes: string[];
  requiredScreenshotRoutes: string[];
  screenshotSha256s: Record<string, string>;
  assetPaths: string[];
  searchTerms: string[];
  chatPrompt: string;
  now?: () => string;
  fetcher?: (url: string, init?: RequestInit) => Promise<Response>;
}

export interface LiveVerificationEvidence {
  schemaVersion: 1;
  observedAt: string;
  bookId: string;
  observations: LiveObservation[];
  shelfLabelSha256: string;
  searchTermSha256s: string[];
  chatResponseSha256: string;
  liveMatrixSha256: string;
}

export async function collectLiveVerification(input: LiveVerificationInput): Promise<LiveVerificationEvidence> {
  const fetcher = input.fetcher ?? fetch;
  const worker = input.workerUrl.replace(/\/+$/u, "");
  const frontend = input.frontendUrl.replace(/\/+$/u, "");
  if (!/^[a-z0-9][a-z0-9-]{0,127}$/u.test(input.bookId)) throw new Error("live verification book id is invalid");
  for (const route of input.requiredScreenshotRoutes) {
    if (!SHA256.test(input.screenshotSha256s[route] ?? "")) {
      throw new Error(`required screenshot evidence is missing for ${route}`);
    }
  }

  const observations: LiveObservation[] = [];
  const observe = async (category: LiveObservation["category"], url: string, init?: RequestInit, screenshotSha256?: string) => {
    const response = await fetcher(url, init);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const observation: LiveObservation = {category, url, method: init?.method === "POST" ? "POST" : "GET",
      status: response.status, contentType: response.headers.get("content-type"), bytes: bytes.byteLength,
      bodySha256: sha256(bytes)};
    if (screenshotSha256) observation.screenshotSha256 = screenshotSha256;
    observations.push(observation);
    if (!response.ok) throw new Error(`live verification failed ${response.status} for ${url}`);
    return new TextDecoder().decode(bytes);
  };

  const catalog = await observe("worker", `${worker}/api/books`);
  const parsedCatalog = JSON.parse(catalog) as {books?: Array<{id?: string}>};
  if (!parsedCatalog.books?.some((book) => book.id === input.bookId)) throw new Error(`live catalog is missing ${input.bookId}`);
  await observe("worker", `${worker}/api/books/${encodeURIComponent(input.bookId)}/previews`);
  await observe("worker", `${worker}/api/books/${encodeURIComponent(input.bookId)}/concepts`);
  for (const asset of input.assetPaths) {
    await observe("asset", `${worker}/api/books/${encodeURIComponent(input.bookId)}/assets/${asset.split("/").map(encodeURIComponent).join("/")}`);
  }
  const frontendBodies: string[] = [];
  for (const route of input.representativeRoutes) {
    const normalized = route.startsWith("/") ? route : `/${route}`;
    frontendBodies.push(await observe("frontend", `${frontend}${normalized}`, undefined, input.screenshotSha256s[route]));
  }
  const combinedFrontend = frontendBodies.join("\n");
  if (!combinedFrontend.includes(input.shelfLabel)) throw new Error("live frontend is missing the expected shelf label");
  for (const term of input.searchTerms) {
    if (!combinedFrontend.toLowerCase().includes(term.toLowerCase())) throw new Error("live frontend is missing an expected search term");
  }
  const chatBody = await observe("chat", `${worker}/api/books/${encodeURIComponent(input.bookId)}/chat`, {
    method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({messages: [{role: "user", content: input.chatPrompt}]})});

  const matrixCore = observations.map(({category, url, method, status, contentType, bytes, bodySha256, screenshotSha256}) =>
    ({category, url, method, status, contentType, bytes, bodySha256, screenshotSha256: screenshotSha256 ?? null}));
  return {schemaVersion: 1, observedAt: (input.now ?? (() => new Date().toISOString()))(), bookId: input.bookId,
    observations, shelfLabelSha256: sha256(input.shelfLabel), searchTermSha256s: input.searchTerms.map(sha256),
    chatResponseSha256: sha256(chatBody), liveMatrixSha256: sha256(JSON.stringify(matrixCore))};
}
