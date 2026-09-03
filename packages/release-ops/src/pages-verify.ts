// ABOUTME: Pages verification — the deployed page must carry the build-commit marker the plan binds.
// ABOUTME: The record digests the observed marker; a missing, different, or unreachable marker fails closed.
import { createHash } from "node:crypto";

const sha256 = (input: string) => createHash("sha256").update(input, "utf8").digest("hex");

export class PagesVerificationError extends Error {
  constructor(readonly code: string, detail: string) {
    super(`${code}: ${detail}`);
    this.name = "PagesVerificationError";
  }
}

/** The `<meta name="build-commit" content="<sha>">` the frontend build stamps; null when absent or unresolved. */
export function extractBuildCommit(html: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/giu) ?? []) {
    if (!/\bname\s*=\s*"build-commit"/iu.test(tag)) continue;
    const content = /\bcontent\s*=\s*"([^"]*)"/iu.exec(tag)?.[1] ?? "";
    return /^[a-f0-9]{40}$/u.test(content) ? content : null;
  }
  return null;
}

export async function verifyPagesDeployment({
  deploymentUrl, frontendCommit, fetchImpl = fetch,
}: {
  deploymentUrl: string;
  frontendCommit: string;
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
}): Promise<{frontendCommitSha256: string}> {
  const response = await fetchImpl(deploymentUrl, {headers: {"cache-control": "no-cache"}});
  if (!response.ok) throw new PagesVerificationError("pages-unreachable", `${deploymentUrl} responded ${response.status}`);
  const marker = extractBuildCommit(await response.text());
  if (marker === null) throw new PagesVerificationError("pages-marker-missing", `${deploymentUrl} carries no build-commit marker`);
  if (marker !== frontendCommit) {
    throw new PagesVerificationError("pages-marker-mismatch", `deployment is built from ${marker}; the plan binds ${frontendCommit}`);
  }
  return {frontendCommitSha256: sha256(marker)};
}
