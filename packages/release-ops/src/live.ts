// ABOUTME: The runner's live-verification seam over the shared live matrix (catalog, reading, previews, chat).
// ABOUTME: Yields only the matrix digest, the probed book id, and the chat response digest; a failed matrix throws.
import { verifyLiveSurfaces } from "../../../scripts/walgit-publish/live-verify.mjs";

export async function verifyLiveRelease({
  baseUrl, slug, fetchImpl,
}: {
  baseUrl: string;
  slug: string;
  releaseId: string;
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
}): Promise<{liveMatrixSha256: string; chatProbeBookId: string; chatResponseSha256: string}> {
  const matrix = await verifyLiveSurfaces(fetchImpl ? {baseUrl, slug, fetchImpl} : {baseUrl, slug});
  return {liveMatrixSha256: matrix.liveMatrixSha256, chatProbeBookId: slug, chatResponseSha256: matrix.chatResponseSha256};
}
