// ABOUTME: Read-only audit that rebuilds each staged book from its Walgit packet with the runner's inventory builder and compares it, object by object, with what production serves.
// ABOUTME: Resolves each book's live prefix from the pointer and catalogs, classifies every object, assigns a verdict, and writes a content-addressed report; it never writes to storage.
import {createHash} from "node:crypto";
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";

import {buildBookReleaseInventory} from "../book-rewrite/release-wave.mjs";
import {fetchAndMaterializePacket} from "./git-client.mjs";
import {packetInventory} from "./packet-inventory.mjs";
import {tokenSourceFromFile} from "./publish-from-walgit.mjs";
import {preservedIdentity, registeredPreservation, synthesizeImageManifest, verifyPreservedTree} from "./preservation-release.mjs";
import {createReadOnlyR2} from "./r2-read.mjs";

const sha256Hex = (data) => createHash("sha256").update(data).digest("hex");
const CLASSES = ["identical", "equivalent", "differs", "missing_live", "extra_live"];
const DRIFT = new Set(["differs", "missing_live"]);

/** Newest layer that lists the book serves it; otherwise the base prefix; books in neither are absent from the map. */
export function resolveLivePrefixes(pointer, layerCatalogs, baseCatalog) {
  const map = {};
  for (const book of baseCatalog ?? []) {
    map[book.id] = {served_from: "base", release_id: null, prefix: `${pointer.base_prefix}/${book.id}`};
  }
  for (const layer of pointer.layers ?? []) {
    for (const book of layerCatalogs[layer.release_id] ?? []) {
      map[book.id] = {served_from: "layer", release_id: layer.release_id, prefix: `${layer.prefix}/${book.id}`};
    }
  }
  return map;
}

/** Source objects are what a packet carries; everything else is rebuilt by the release builder. */
export const kindOf = (path) => (path === "meta.json" || path.startsWith("notes/") || path.startsWith("assets/") ? "source" : "derived");

const canonical = (value) => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
};

const parseJson = (bytes) => {
  try {
    return {ok: true, value: JSON.parse(bytes.toString("utf8"))};
  } catch {
    return {ok: false};
  }
};

/** The builder owns meta.json's noteCount, so the field never counts as source drift. */
const withoutBuilderFields = (path, value) => {
  if (path !== "meta.json" || !value || typeof value !== "object" || Array.isArray(value)) return value;
  const {noteCount: _noteCount, ...rest} = value;
  return rest;
};

const jsonEquivalent = (path, left, right) => {
  const parsedLeft = parseJson(left);
  const parsedRight = parseJson(right);
  return parsedLeft.ok && parsedRight.ok
    && canonical(withoutBuilderFields(path, parsedLeft.value)) === canonical(withoutBuilderFields(path, parsedRight.value));
};

/** Top-level key delta between two JSON objects, so a differing object says what changed without carrying content. */
const jsonDelta = (path, built, live) => {
  const parsedBuilt = parseJson(built);
  const parsedLive = parseJson(live);
  if (!parsedBuilt.ok || !parsedLive.ok) return undefined;
  const left = withoutBuilderFields(path, parsedBuilt.value);
  const right = withoutBuilderFields(path, parsedLive.value);
  if (!left || !right || typeof left !== "object" || typeof right !== "object" || Array.isArray(left) || Array.isArray(right)) return undefined;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  const delta = {changed: [], only_built: [], only_live: []};
  for (const key of [...keys].sort()) {
    if (!(key in right)) delta.only_built.push(key);
    else if (!(key in left)) delta.only_live.push(key);
    else if (canonical(left[key]) !== canonical(right[key])) delta.changed.push(key);
  }
  return delta;
};

/** One row per path across the built and live sets, each with its kind and class. */
export function classifyObjects(built, live) {
  const liveByPath = new Map(live.map((object) => [object.path, object.bytes]));
  const rows = [];
  for (const object of built) {
    const liveBytes = liveByPath.get(object.path);
    let klass;
    if (liveBytes === undefined) klass = "missing_live";
    else if (Buffer.compare(object.bytes, liveBytes) === 0) klass = "identical";
    else if (jsonEquivalent(object.path, object.bytes, liveBytes)) klass = "equivalent";
    else klass = "differs";
    const row = {path: object.path, kind: kindOf(object.path), class: klass};
    if (klass === "differs") {
      const delta = jsonDelta(object.path, object.bytes, liveBytes);
      if (delta !== undefined) row.json_delta = delta;
    }
    rows.push(row);
    liveByPath.delete(object.path);
  }
  for (const path of liveByPath.keys()) rows.push({path, kind: kindOf(path), class: "extra_live"});
  return rows.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
}

export function verdictFor({objects, packetMatches, buildError}) {
  if (!packetMatches) return "packet_mismatch";
  if (buildError) return "unbuildable";
  if (objects.some((object) => object.kind === "source" && DRIFT.has(object.class))) return "source_drift";
  if (objects.some((object) => object.kind === "derived" && DRIFT.has(object.class))) return "derived_drift";
  return "reproducible";
}

const countClasses = (objects) => Object.fromEntries(CLASSES.map((klass) => [klass, objects.filter((object) => object.class === klass).length]));

/**
 * Fetches the tree at its commit into a temporary checkout and digests it;
 * the caller removes the checkout. In preservation mode the tree is proven
 * against its record and the builder's image manifest is derived from it.
 */
export function packetFetcher({walgit, tokenSource, tempRoot = tmpdir(), kind = "walgit", fetchImpl = fetchAndMaterializePacket}) {
  return async ({slug, sha}) => {
    const jobRoot = mkdtempSync(join(tempRoot, "parity-audit-"));
    const checkout = join(jobRoot, "packet");
    const cleanup = () => rmSync(jobRoot, {recursive: true, force: true});
    try {
      await fetchImpl({baseUrl: walgit, slug, sha, tokenSource, destination: checkout});
      if (kind === "walgit-preservation") {
        const verified = verifyPreservedTree(checkout);
        synthesizeImageManifest(checkout);
        return {checkout, packetSha256: verified.treeSha256, treeSha256: verified.treeSha256, recordSha256: verified.recordSha256, cleanup};
      }
      return {checkout, packetSha256: packetInventory(checkout).packetSha256, cleanup};
    } catch (error) {
      cleanup();
      throw error;
    }
  };
}

/** The objects a runner release would write for the book, keyed relative to the book directory. */
export function buildObjects(checkout, id) {
  const targetPrefix = "audit";
  const built = buildBookReleaseInventory({id, directory: checkout, targetPrefix});
  const strip = `${targetPrefix}/${id}/`;
  return {
    objects: built.payloads.map((payload) => ({path: payload.key.slice(strip.length), bytes: Buffer.isBuffer(payload.content) ? payload.content : Buffer.from(payload.content, "utf8")})),
    meta: built.meta,
  };
}

const readLive = async (r2, prefix, concurrency = 8) => {
  const listed = await r2.list(`${prefix}/`);
  const objects = [];
  for (let index = 0; index < listed.length; index += concurrency) {
    const batch = listed.slice(index, index + concurrency);
    const fetched = await Promise.all(batch.map(async ({key}) => {
      const object = await r2.get(key);
      if (object === null) throw new Error(`live object vanished while reading: ${key}`);
      return {path: key.slice(prefix.length + 1), bytes: object.bytes};
    }));
    objects.push(...fetched);
  }
  return objects;
};

/**
 * Audits one book. Storage is read only after the packet has been fetched,
 * digest-verified, and built, so an untrusted or unbuildable packet never
 * touches R2.
 */
export async function auditBook({entry, livePrefixes, r2, fetchPacket, build = buildObjects, catalogRows = {}}) {
  const base = {id: entry.id, walgit_sha: entry.walgit_sha, packet_sha256: entry.packet_sha256};
  const live = livePrefixes[entry.id];
  if (!live) return {...base, verdict: "unresolved", live: null, counts: countClasses([]), objects: []};

  const fetched = await fetchPacket({slug: entry.id, sha: entry.walgit_sha});
  try {
    const packetMatches = fetched.packetSha256 === entry.packet_sha256;
    if (!packetMatches) {
      return {...base, fetched_packet_sha256: fetched.packetSha256, live, verdict: verdictFor({objects: [], packetMatches}), counts: countClasses([]), objects: []};
    }
    let built;
    try {
      const result = build(fetched.checkout, entry.id);
      built = Array.isArray(result) ? {objects: result, meta: null} : result;
    } catch (error) {
      const buildError = error instanceof Error ? error.message : String(error);
      return {...base, fetched_packet_sha256: fetched.packetSha256, live, verdict: verdictFor({objects: [], packetMatches, buildError}), build_error: buildError, counts: countClasses([]), objects: []};
    }
    const liveObjects = await readLive(r2, live.prefix);
    const objects = classifyObjects(built.objects, liveObjects);
    const row = catalogRows[entry.id];
    const catalogRow = built.meta === null || row === undefined ? undefined
      : canonical(built.meta) === canonical(row) ? "equivalent" : "differs";
    return {
      ...base,
      fetched_packet_sha256: fetched.packetSha256,
      live,
      verdict: verdictFor({objects, packetMatches}),
      counts: countClasses(objects),
      ...(catalogRow === undefined ? {} : {catalog_row: catalogRow}),
      objects,
    };
  } finally {
    fetched.cleanup();
  }
}

/** Digest over the report with the wall-clock field removed, so identical inputs yield identical digests. */
export function reportDigest(report) {
  const {generated_at: _generatedAt, report_sha256: _digest, ...rest} = report;
  return sha256Hex(canonical(rest));
}

const summarize = (books) => {
  const verdicts = {};
  const servedFrom = {};
  for (const book of books) {
    verdicts[book.verdict] = (verdicts[book.verdict] ?? 0) + 1;
    const key = book.live?.served_from ?? "unresolved";
    servedFrom[key] = (servedFrom[key] ?? 0) + 1;
  }
  return {books: books.length, verdicts, served_from: servedFrom};
};

export function renderMarkdown(report) {
  const lines = [
    `# Packet-versus-live parity audit`,
    ``,
    `Inventory generation \`${report.inventory_sha256.slice(0, 8)}…\`, pointer \`${report.pointer_sha256.slice(0, 8)}…\`, report \`${report.report_sha256.slice(0, 8)}…\`, generated ${report.generated_at}.`,
    ``,
    `| Verdict | Books |`,
    `| --- | --- |`,
    ...Object.entries(report.summary.verdicts).sort().map(([verdict, count]) => `| ${verdict} | ${count} |`),
    ``,
    `| Book | Served from | Verdict | identical | equivalent | differs | missing live | extra live | catalog row |`,
    `| --- | --- | --- | --- | --- | --- | --- | --- | --- |`,
    ...report.books.map((book) => `| ${book.id} | ${book.live ? `${book.live.served_from}${book.live.release_id ? ` (${book.live.release_id})` : ""}` : "unresolved"} | ${book.verdict} | ${book.counts.identical} | ${book.counts.equivalent} | ${book.counts.differs} | ${book.counts.missing_live} | ${book.counts.extra_live} | ${book.catalog_row ?? ""} |`),
    ``,
  ];
  const drifted = report.books.filter((book) => book.objects.some((object) => DRIFT.has(object.class)));
  if (drifted.length > 0) {
    lines.push(`## Differing or missing objects`, ``);
    for (const book of drifted) {
      lines.push(`- **${book.id}** (${book.verdict}): ${book.objects.filter((object) => DRIFT.has(object.class)).map((object) => `${object.path} [${object.class}${object.json_delta ? `: changed ${object.json_delta.changed.join("|") || "-"}; only built ${object.json_delta.only_built.join("|") || "-"}; only live ${object.json_delta.only_live.join("|") || "-"}` : ""}]`).join(", ")}`);
    }
    lines.push(``);
  }
  return lines.join("\n");
};

/** The identity the rail carries for a reconciled packet is the reconcile journal's after-identity. */
export function reconciledEntry(entry, journal) {
  const row = journal?.entries?.find((candidate) => candidate.slug === entry.id);
  return row ? {...entry, walgit_sha: row.walgit_sha_after, packet_sha256: row.packet_sha256_after} : entry;
}

/** Reads the live pointer and every catalog it names, and resolves where each book is served from. */
export async function loadLiveContext(r2, pointerKey = "infinity-notes/active-release.json") {
  const pointerObject = await r2.get(pointerKey);
  if (pointerObject === null) throw new Error("the active release pointer could not be read");
  const pointer = JSON.parse(pointerObject.bytes.toString("utf8"));
  const catalogOf = async (prefix) => {
    const object = await r2.get(`${prefix}/_catalog.json`);
    if (object === null) return [];
    const parsed = JSON.parse(object.bytes.toString("utf8"));
    return Array.isArray(parsed) ? parsed : parsed.books ?? [];
  };
  const layerCatalogs = {};
  for (const layer of pointer.layers ?? []) layerCatalogs[layer.release_id] = await catalogOf(layer.prefix);
  const baseCatalog = await catalogOf(pointer.base_prefix);
  const livePrefixes = resolveLivePrefixes(pointer, layerCatalogs, baseCatalog);
  const catalogRows = {};
  for (const row of baseCatalog) catalogRows[row.id] = row;
  for (const layer of pointer.layers ?? []) for (const row of layerCatalogs[layer.release_id]) catalogRows[row.id] = row;
  // The served-catalog artifact the Worker's fast path reads must carry the
  // same books the per-prefix walk would merge; the newest layer is the only
  // one probed, matching releases.ts.
  const newest = (pointer.layers ?? []).at(-1);
  const servedCatalog = newest
    ? await (async () => {
      const object = await r2.get(`${newest.prefix}/_merged_catalog.json`);
      return object === null ? null : JSON.parse(object.bytes.toString("utf8"));
    })()
    : null;
  const mergedCatalogArtifact = {prefix: newest?.prefix ?? null, served: servedCatalog, walked: {books: Object.values(catalogRows).sort((left, right) => left.title.localeCompare(right.title))}};
  return {pointer, pointerObject, layerCatalogs, baseCatalog, livePrefixes, catalogRows, mergedCatalogArtifact};
}

const readEnv = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set; load the read-only R2 key into the environment first`);
  return value;
};

export async function main(argv) {
  const {values} = parseArgs({
    args: argv,
    options: {
      inventory: {type: "string", default: ".infinity-notes/bookops/walgit-migration/inventory.json"},
      "reconcile-journal": {type: "string", default: ".infinity-notes/bookops/walgit-migration/reconcile-journal.json"},
      walgit: {type: "string", default: "https://walgit-edge-production.up.railway.app/books"},
      "walgit-token-file": {type: "string"},
      out: {type: "string", default: ".infinity-notes/bookops/walgit-migration/parity"},
      only: {type: "string", multiple: true, default: []},
      limit: {type: "string"},
      preserved: {type: "boolean", default: false},
      "preserved-walgit": {type: "string", default: "https://walgit-edge-production.up.railway.app/preserved"},
      "bookops-root": {type: "string", default: ".infinity-notes/bookops"},
    },
  });
  if (!values["walgit-token-file"]) throw new Error("--walgit-token-file is required");
  const r2 = createReadOnlyR2({accountId: readEnv("R2_ACCOUNT_ID"), accessKeyId: readEnv("R2_ACCESS_KEY_ID"), secretAccessKey: readEnv("R2_SECRET_ACCESS_KEY"), bucket: readEnv("R2_BUCKET_NAME")});
  const inventory = JSON.parse(readFileSync(resolve(values.inventory), "utf8"));

  const {pointerObject, livePrefixes, catalogRows, mergedCatalogArtifact} = await loadLiveContext(r2);
  // A present-but-divergent served catalog would silently shadow the walk in
  // production; a missing one only costs the fast path, so it is reported.
  if (mergedCatalogArtifact.served !== null) {
    const servedIds = (mergedCatalogArtifact.served.books ?? []).map((row) => row.id).sort();
    const walkedIds = mergedCatalogArtifact.walked.books.map((row) => row.id).sort();
    if (JSON.stringify(servedIds) !== JSON.stringify(walkedIds)) {
      throw new Error(`the newest layer's _merged_catalog.json serves a book set that differs from the per-prefix walk (${mergedCatalogArtifact.prefix})`);
    }
  } else {
    console.error(`note: the newest layer carries no _merged_catalog.json; the Worker serves via the per-prefix walk (${mergedCatalogArtifact.prefix})`);
  }

  const tokenSource = tokenSourceFromFile(values["walgit-token-file"]);
  const kind = values.preserved ? "walgit-preservation" : "walgit";
  const fetchPacket = packetFetcher({walgit: (values.preserved ? values["preserved-walgit"] : values.walgit).replace(/\/$/, ""), tokenSource, kind});
  let entries;
  if (values.preserved) {
    entries = [];
    for (const entry of inventory.entries.filter((candidate) => candidate.class === "workspace-incomplete")) {
      if (values.only.length > 0 && !values.only.includes(entry.id)) continue;
      const registered = registeredPreservation(resolve(values["bookops-root"]), entry.id);
      if (!registered) throw new Error(`no preservation registration event for ${entry.id}`);
      entries.push(await preservedIdentity({slug: entry.id, registered, fetchPreserved: fetchPacket}));
    }
  } else {
    const journal = existsSync(resolve(values["reconcile-journal"])) ? JSON.parse(readFileSync(resolve(values["reconcile-journal"]), "utf8")) : null;
    entries = inventory.entries.filter((entry) => entry.class === "already-staged").map((entry) => reconciledEntry(entry, journal));
    if (values.only.length > 0) entries = entries.filter((entry) => values.only.includes(entry.id));
  }
  if (values.limit) entries = entries.slice(0, Number(values.limit));

  const books = [];
  for (const entry of entries) {
    const started = Date.now();
    const result = await auditBook({entry, livePrefixes, r2, fetchPacket, catalogRows});
    books.push(result);
    process.stderr.write(`${result.id}: ${result.verdict} (${result.live?.served_from ?? "unresolved"}) ${JSON.stringify(result.counts)} ${Date.now() - started}ms\n`);
  }

  const report = {
    schema_version: 1,
    kind: "walgit/parity-audit",
    generated_at: new Date().toISOString(),
    inventory_sha256: inventory.inventory_sha256,
    pointer_sha256: sha256Hex(pointerObject.bytes),
    walgit_base_url: values.walgit,
    summary: summarize(books),
    books,
  };
  report.report_sha256 = reportDigest(report);
  const outDir = resolve(values.out);
  mkdirSync(outDir, {recursive: true});
  writeFileSync(join(outDir, "parity-audit.json"), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(outDir, "parity-audit.md"), renderMarkdown(report));
  process.stdout.write(`${JSON.stringify({summary: report.summary, report_sha256: report.report_sha256, out: outDir})}\n`);
  return 0;
}

/** Renders an error and every `cause` beneath it, one per line. */
export function errorChain(error) {
  const lines = [];
  for (let current = error, depth = 0; current !== undefined && current !== null && depth < 10; current = current instanceof Error ? current.cause : undefined, depth += 1) {
    const text = current instanceof Error ? current.message : String(current);
    lines.push(depth === 0 ? text : `  caused by: ${text}`);
  }
  return lines.join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main(process.argv.slice(2)).then((code) => process.exit(code)).catch((error) => {
    process.stderr.write(`${errorChain(error)}\n`);
    process.exit(1);
  });
}
