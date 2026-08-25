export interface PublicPreviewSnapshotFile {
  path: string;
  bytes: number;
  sha256: string;
  content_base64: string;
}

export interface PublicPreviewSnapshot {
  schema_version: 1;
  kind: "review/public-preview-snapshot";
  snapshot_id: string;
  book_id: string;
  packet_id: string;
  gate_id: string;
  created_at: string;
  expires_at: string;
  manifest_sha256: string;
  bundle_sha256: string;
  files: readonly PublicPreviewSnapshotFile[];
}
