// BookOps curation adapter. Tracked curation writes require the
// shared:curation lease; suggestions and generated drafts remain
// non-authoritative until the reviewed tracked records pass the gate. A
// private-authoring-complete book can never add itself to curation, and a
// curated id absent from the exact release manifest can never enter a plan.
import { assertLeaseAuthority, showLease } from "../stores/leases.ts";

export const SHARED_CURATION_RESOURCE = "shared:curation";

// Curation writes are coordinated only under the shared:curation lease.
export function assertCurationAuthority(runtimeRoot: string, authority: {
  coordinator_instance_id: string;
  attempt_id: string;
  epoch: number;
  fencing_token_sha256: string;
}): void {
  assertLeaseAuthority(runtimeRoot, {
    resource_id: SHARED_CURATION_RESOURCE,
    ...authority,
  });
}

export function curationLeaseHeld(runtimeRoot: string): boolean {
  return showLease(runtimeRoot, SHARED_CURATION_RESOURCE) !== null;
}

// A book's own authoring completion can never mutate curation: curation
// changes arrive only through the leased gate over reviewed tracked records.
export function canSelfCurate(): false {
  return false;
}

// A curated id may enter a release plan only when it appears in the exact
// reviewed release manifest.
export function curatedIdMayEnterPlan(curatedId: string, releaseManifestIds: string[]): boolean {
  return releaseManifestIds.includes(curatedId);
}

// A private-authoring-complete book cannot add itself to curation: the
// curation record set is compared before and after authoring work, and any
// curation growth attributable to the book is rejected.
export function detectSelfCuration({
  presentationId, curationBefore, curationAfter,
}: {
  presentationId: string;
  curationBefore: string[];
  curationAfter: string[];
}): {selfCurated: boolean; added: string[]} {
  const before = new Set(curationBefore);
  const added = curationAfter.filter((id) => !before.has(id));
  const selfCurated = added.includes(presentationId);
  return {selfCurated, added};
}
