// ABOUTME: Type declarations for the release-wave planner used by release custody.
// ABOUTME: The plan shape is the exact object the Worker's upload route digests.
export interface PlannedEntry { key: string; bytes: number; sha256: string }
export interface ReleaseUploadPlan {
  schema_version: 1;
  status: string;
  releaseId: string;
  targetPrefix: string;
  frontendCommit: string;
  releaseType: "addition" | "replacement";
  books: string[];
  bookIds: string[];
  curatedCatalogIds: string[];
  manifestSha256: string;
  pointerBefore: unknown;
  pointerBeforeSha256: string;
  pointerBeforeEtag: string | null;
  activeCatalogIds: string[];
  activeCatalogBooks: Array<Record<string, unknown>>;
  imageManifestSha256: string;
  sourceProvenance: unknown;
  expectedInventory: PlannedEntry[];
  planSha256: string;
}
export function buildReleasePlan(
  manifest: unknown,
  remote: unknown,
  options?: {resolveDirectory?: (book: {id: string}) => string},
): ReleaseUploadPlan;
export function buildBookReleaseInventory(book: {id: string; directory: string; targetPrefix: string}): {
  entries: PlannedEntry[];
  payloads: Array<{key: string; content: string | Buffer}>;
  meta: Record<string, unknown>;
  imageManifestSha256: string;
};
export function releasePlanSha256(plan: unknown): string;
export function mergedCatalogContent(
  activeBooks: Array<Record<string, unknown>>,
  bookMetas: Array<Record<string, unknown>>,
): string;
