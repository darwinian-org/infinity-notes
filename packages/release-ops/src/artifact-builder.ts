// The single pure deterministic release artifact assembler. Derivation
// (parsing notes into preview/search/note records) happens exactly once
// through the canonical indexers; both the local planning client and the
// Worker's target construction feed the derived inputs into this shared
// assembly so their inventories can never diverge. This surface is free of
// Node-only dependencies beyond node:crypto (no fs, no path, no process).
import { createHash } from "node:crypto";

const sha256 = (input: string): string => createHash("sha256").update(input, "utf8").digest("hex");

// Locale-independent whole-string ordering (r2KeyOrder parity with the
// legacy builder: plain code-point comparison, never the ambient locale).
export const r2KeyOrder = (left: string, right: string): number =>
  left === right ? 0 : left < right ? -1 : 1;

// Byte-parity with the legacy builder: plain JSON.stringify over the
// already-deterministically-constructed inputs.
export const stableJson = (value: unknown): string => JSON.stringify(value);

export interface InventoryEntry {
  key: string;
  content: string | Buffer;
  sha256: string;
  bytes: number;
}

export const inventoryEntry = (key: string, content: string | Buffer): InventoryEntry => {
  const buffer = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
  return {key, content, sha256: createHash("sha256").update(buffer).digest("hex"), bytes: buffer.length};
};

export interface DerivedNote {
  relativePath: string;
  content: string;
  /** Whole-document previews map (carried on every note; emitted once). */
  preview: unknown;
  /** Whole-document search index (carried on every note; emitted once). */
  searchDocument: unknown;
  noteRecord: unknown;
  noteRecordPath: string;
}

export interface DerivedAsset {
  path: string;
  sha256: string;
  mime: string;
  bytes: Buffer;
}

export interface BuiltInventory {
  entries: InventoryEntry[];
  inventorySha256: string;
}

// Deterministic assembly over derived inputs. `meta` already carries the
// worker-computed noteCount.
export function buildInventoryFromInputs({
  targetPrefix, bookId, meta, notes, publishableAssets,
}: {
  targetPrefix: string;
  bookId: string;
  meta: Record<string, unknown>;
  notes: DerivedNote[];
  publishableAssets: DerivedAsset[];
}): BuiltInventory {
  const sortedNotes = [...notes].sort((l, r) => r2KeyOrder(l.relativePath, r.relativePath));
  const rebuiltMeta = stableJson({...meta, noteCount: sortedNotes.length});
  const assetManifestFiles = publishableAssets.map(({path, sha256: assetSha, mime}) => ({
    path, sha256: assetSha, mime,
  }));
  const entries: InventoryEntry[] = [
    ...sortedNotes.map((note) =>
      inventoryEntry(`${targetPrefix}/${bookId}/notes/${note.relativePath}`, note.content)),
    inventoryEntry(`${targetPrefix}/${bookId}/meta.json`, rebuiltMeta),
    inventoryEntry(`${targetPrefix}/${bookId}/_previews.json`, stableJson(sortedNotes[0]?.preview ?? {})),
    // buildSearchIndex already returns its serialized document; wrap only
    // non-string derived documents.
    inventoryEntry(`${targetPrefix}/${bookId}/_search_index.json`,
      typeof sortedNotes[0]?.searchDocument === "string"
        ? sortedNotes[0].searchDocument
        : stableJson(sortedNotes[0]?.searchDocument ?? {})),
    ...sortedNotes.map((note) =>
      inventoryEntry(`${targetPrefix}/${bookId}/_notes/${note.noteRecordPath}.json`, stableJson(note.noteRecord))),
    ...publishableAssets.map((asset) =>
      inventoryEntry(`${targetPrefix}/${bookId}/assets/${asset.path}`, asset.bytes)),
    inventoryEntry(`${targetPrefix}/${bookId}/_asset-manifest.json`,
      `${stableJson({schema_version: 1, files: assetManifestFiles})}\n`),
    inventoryEntry(`${targetPrefix}/${bookId}/_upload-pending-prune.json`,
      `{"schema_version":1,"attempted_raw":[],"stale_derived":[]}\n`),
  ];
  const inventorySha256 = sha256(entries.map((entry) => `${entry.key}\0${entry.sha256}\0`).join(""));
  return {entries, inventorySha256};
}

export function planSha256For(entries: InventoryEntry[]): string {
  return sha256(entries.map((entry) => `${entry.key}\0${entry.sha256}\0`).join(""));
}
void sha256;
