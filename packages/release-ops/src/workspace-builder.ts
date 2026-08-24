import {createHash} from "node:crypto";
import {existsSync, lstatSync, readFileSync, readdirSync} from "node:fs";
import {join, relative, resolve, sep} from "node:path";
import {buildBookIndex, buildSearchIndex, parseNote} from "@infinity-notes/note-processor";
import {buildInventoryFromInputs, inventoryEntry, type DerivedAsset, type DerivedNote, type InventoryEntry} from "./artifact-builder.ts";

const sha256 = (value: Buffer | string): string => createHash("sha256").update(value).digest("hex");
const safeId = (value: string): boolean => /^[a-z0-9][a-z0-9-]{0,127}$/u.test(value);

export interface WorkspaceReleaseInput {
  schema_version: 1;
  release_id: string;
  release_type: "addition" | "replacement";
  book_id: string;
  book_root: string;
  target_prefix: string;
}

function markdownFiles(notesRoot: string): Array<{path: string; content: string}> {
  const files: Array<{path: string; content: string}> = [];
  const walk = (directory: string) => {
    for (const entry of readdirSync(directory, {withFileTypes: true}).sort((left, right) => left.name.localeCompare(right.name))) {
      if (entry.name === "source") continue;
      const local = join(directory, entry.name);
      if (lstatSync(local).isSymbolicLink()) throw new Error(`release workspace refuses symlink: ${local}`);
      if (entry.isDirectory()) walk(local);
      else if (entry.isFile() && entry.name.endsWith(".md")) {
        const path = relative(notesRoot, local).split(sep).join("/");
        files.push({path, content: readFileSync(local, "utf8")});
      }
    }
  };
  walk(notesRoot);
  return files.sort((left, right) => left.path.localeCompare(right.path));
}

function publishableAssets(root: string, manifest: {files?: unknown}): DerivedAsset[] {
  if (!Array.isArray(manifest.files)) throw new Error("canonical image manifest files must be an array");
  const assets: DerivedAsset[] = [];
  for (const raw of manifest.files) {
    if (!raw || typeof raw !== "object") throw new Error("canonical image manifest contains an invalid entry");
    const file = raw as {path?: unknown; publishable?: unknown; sha256?: unknown; bytes?: unknown; mime?: unknown};
    if (file.publishable !== true) continue;
    if (typeof file.path !== "string" || file.path.startsWith("/") || file.path.includes("..") || file.path.includes("\\") ||
      typeof file.sha256 !== "string" || !/^[a-f0-9]{64}$/u.test(file.sha256) ||
      !Number.isSafeInteger(file.bytes) || typeof file.mime !== "string") throw new Error("canonical image manifest publishable entry is invalid");
    const local = join(root, "assets", ...file.path.split("/"));
    if (!existsSync(local) || !lstatSync(local).isFile() || lstatSync(local).isSymbolicLink()) throw new Error(`approved asset is missing or unsafe: ${file.path}`);
    const bytes = readFileSync(local);
    if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) throw new Error(`approved asset drift: ${file.path}`);
    assets.push({path: file.path, sha256: file.sha256, mime: file.mime, bytes});
  }
  return assets.sort((left, right) => left.path.localeCompare(right.path));
}

function publicEntry(entry: InventoryEntry): {key: string; bytes: number; sha256: string} {
  return {key: entry.key, bytes: entry.bytes, sha256: entry.sha256};
}

export function materializeWorkspaceReleaseInput(input: WorkspaceReleaseInput, options: {baseDirectory?: string} = {}) {
  if (input.schema_version !== 1 || !safeId(input.release_id) || !safeId(input.book_id) ||
    !input.target_prefix.endsWith(`/${input.release_id}/books`)) throw new Error("workspace release identity is invalid");
  const root = resolve(options.baseDirectory ?? process.cwd(), input.book_root);
  const metaPath = join(root, "meta.json"), notesRoot = join(root, "notes");
  const imageManifestPath = join(root, "book-build", "image-manifest.json");
  if (!existsSync(metaPath) || !existsSync(notesRoot) || !existsSync(imageManifestPath)) {
    throw new Error("workspace release requires meta.json, notes, and canonical book-build/image-manifest.json");
  }
  const meta = JSON.parse(readFileSync(metaPath, "utf8")) as Record<string, unknown>;
  if (meta.id !== input.book_id) throw new Error("workspace metadata identity does not match book_id");
  const rawNotes = markdownFiles(notesRoot);
  if (rawNotes.length === 0) throw new Error("workspace release requires public Markdown notes");
  const index = buildBookIndex(rawNotes.map((note) => parseNote(note.path.replace(/\.md$/u, ""), note.content)));
  const searchDocument = buildSearchIndex(Object.values(index.notes));
  const notes: DerivedNote[] = rawNotes.map((note) => {
    const notePath = note.path.replace(/\.md$/u, "");
    return {relativePath: note.path, content: note.content, preview: index.previews, searchDocument,
      noteRecord: index.notes[notePath], noteRecordPath: notePath};
  });
  const imageManifestBytes = readFileSync(imageManifestPath);
  const imageManifest = JSON.parse(imageManifestBytes.toString("utf8"));
  const assets = publishableAssets(root, imageManifest);
  const built = buildInventoryFromInputs({targetPrefix: input.target_prefix, bookId: input.book_id,
    meta, notes, publishableAssets: assets});
  const catalogMeta = {...meta, noteCount: rawNotes.length};
  const entries = [...built.entries,
    inventoryEntry(`${input.target_prefix}/_catalog.json`, JSON.stringify({books: [catalogMeta]}))];
  const publicEntries = entries.map(publicEntry);
  const manifestSha256 = sha256(JSON.stringify({schema_version: 1, release_id: input.release_id,
    release_type: input.release_type, book_id: input.book_id, target_prefix: input.target_prefix,
    image_manifest_sha256: sha256(imageManifestBytes), entries: publicEntries}));
  return {schema_version: 1 as const, release_id: input.release_id, release_type: input.release_type,
    book_id: input.book_id, target_prefix: input.target_prefix, manifest_sha256: manifestSha256,
    entries: publicEntries, files: entries.map((entry) => ({key: entry.key,
      content_base64: Buffer.isBuffer(entry.content)
        ? entry.content.toString("base64") : Buffer.from(entry.content, "utf8").toString("base64")}))};
}
