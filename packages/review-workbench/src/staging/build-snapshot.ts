import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {materializeWorkspaceReleaseInput} from "@infinity-notes/release-ops/workspace-builder";
import {assertPublicSafePreview} from "./privacy-policy.ts";
import type {PublicPreviewSnapshot, PublicPreviewSnapshotFile} from "./snapshot-contract.ts";

const sha256 = (value: Buffer | string): string => createHash("sha256").update(value).digest("hex");
const canonical = (value: unknown): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value as Record<string, unknown>).sort().map((key) =>
    `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
};

export interface BuildPublicPreviewInput {
  bookRoot: string;
  bookId: string;
  packetId: string;
  gateId: string;
  createdAt: string;
  expiresAt: string;
  privateIdentities: string[];
}

export function buildPublicPreviewSnapshot(input: BuildPublicPreviewInput): PublicPreviewSnapshot {
  const bookRoot = resolve(input.bookRoot);
  const identityDigest = sha256(canonical({book_id: input.bookId, packet_id: input.packetId,
    gate_id: input.gateId, created_at: input.createdAt, expires_at: input.expiresAt}));
  const releaseId = `review-${identityDigest.slice(0, 24)}`;
  const built = materializeWorkspaceReleaseInput({schema_version: 1, release_id: releaseId,
    release_type: "addition", book_id: input.bookId, book_root: bookRoot,
    target_prefix: `infinity-notes/review-previews/${releaseId}/books`}, {baseDirectory: "/"});
  const inventory = new Map(built.entries.map((entry) => [entry.key, entry]));
  const files: PublicPreviewSnapshotFile[] = built.files
    .filter((file) => !file.key.endsWith("/_upload-pending-prune.json"))
    .map((file) => {
      const entry = inventory.get(file.key)!;
      return {path: file.key, bytes: entry.bytes, sha256: entry.sha256, content_base64: file.content_base64};
    });
  const sourceManifest = JSON.parse(readFileSync(join(bookRoot, "book-build", "source-manifest.json"), "utf8")) as {
    intended_publication?: {quotations?: {status?: string}};
  };
  assertPublicSafePreview({files, privateIdentities: input.privateIdentities,
    quotationPublicationApproved: sourceManifest.intended_publication?.quotations?.status === "approved"});
  const bundleSha256 = sha256(canonical(files.map(({path, bytes, sha256: digest}) => ({path, bytes, sha256: digest}))));
  const core = {schema_version: 1 as const, kind: "review/public-preview-snapshot" as const,
    book_id: input.bookId, packet_id: input.packetId, gate_id: input.gateId,
    created_at: input.createdAt, expires_at: input.expiresAt,
    manifest_sha256: built.manifest_sha256, bundle_sha256: bundleSha256, files};
  return {...core, snapshot_id: sha256(canonical(core))};
}
