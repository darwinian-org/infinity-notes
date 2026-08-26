// The five-slot scheduler: four ordinary author slots plus one
// flex/verifier slot. The ready queue orders candidates by eligibility,
// gate dependencies, priority, retry policy, global resource conflicts,
// checkpoint restorability, and verifier capacity. Capacity changes
// require a successor batch; an active manifest is never revised in place.
export interface SchedulerCandidate {
  presentationId: string;
  resourceId: string;
  targetMilestone: string;
  priority: number;
  retries: number;
  requiresSharedPlatform: boolean;
  requiresSharedCuration: boolean;
  requiresVerifier: boolean;
  checkpointSupportsStage: boolean;
  blocked: boolean;
}

export const DEFAULT_SLOT_CAPACITY = {
  authorSlots: 4,
  flexVerifierSlots: 1,
} as const;

export interface SlotAssignment {
  presentationId: string;
  resourceId: string;
  targetMilestone: string;
  attemptId: string;
  slot: "author-1" | "author-2" | "author-3" | "author-4" | "flex-verifier";
}

export interface SchedulerState {
  heldResources: Set<string>;
  sharedPlatformHeld: boolean;
  sharedCurationHeld: boolean;
  verifierBusy: boolean;
}

// One initial attempt plus one explicitly authorized repair attempt.
const MAX_RETRIES = 1;

export function selectBoundedPresentation(
  candidates: SchedulerCandidate[],
  presentationId: string | null,
  batchPresentations: readonly string[],
): SchedulerCandidate[] {
  if (presentationId === null) return candidates;
  if (!/^[a-z0-9][a-z0-9-]{0,127}$/u.test(presentationId)) {
    throw new Error("bounded presentation must be a slug identity");
  }
  if (!batchPresentations.includes(presentationId)) {
    throw new Error(`presentation ${presentationId} is outside the reviewed batch`);
  }
  return candidates.filter((candidate) => candidate.presentationId === presentationId);
}

export function buildReadyQueue(
  candidates: SchedulerCandidate[],
  state: SchedulerState,
  capacity: {authorSlots: number; flexVerifierSlots: number} = DEFAULT_SLOT_CAPACITY,
): {assignments: SlotAssignment[]; deferred: {presentationId: string; reason: string}[]} {
  const deferred: {presentationId: string; reason: string}[] = [];
  const eligible = candidates
    .filter((candidate) => {
      if (candidate.blocked) {
        deferred.push({presentationId: candidate.presentationId, reason: "presentation is blocked"});
        return false;
      }
      if (!candidate.checkpointSupportsStage) {
        deferred.push({
          presentationId: candidate.presentationId,
          reason: "stage requires material recovery the checkpoint policy forbids",
        });
        return false;
      }
      if (candidate.retries > MAX_RETRIES) {
        deferred.push({presentationId: candidate.presentationId, reason: "retry budget exhausted"});
        return false;
      }
      if (state.heldResources.has(candidate.resourceId)) {
        deferred.push({presentationId: candidate.presentationId, reason: "book resource is leased"});
        return false;
      }
      if (candidate.requiresSharedPlatform && state.sharedPlatformHeld) {
        deferred.push({presentationId: candidate.presentationId, reason: "shared platform is serialized"});
        return false;
      }
      if (candidate.requiresSharedCuration && state.sharedCurationHeld) {
        deferred.push({presentationId: candidate.presentationId, reason: "shared curation is serialized"});
        return false;
      }
      return true;
    })
    .sort((left, right) =>
      (left.priority - right.priority)
      || (left.retries - right.retries)
      || (left.presentationId < right.presentationId ? -1 : 1));

  const assignments: SlotAssignment[] = [];
  let authorSlot = 0;
  for (const candidate of eligible) {
    if (candidate.requiresVerifier) {
      if (state.verifierBusy || assignments.some((a) => a.slot === "flex-verifier")) {
        deferred.push({presentationId: candidate.presentationId, reason: "no free verifier slot"});
        continue;
      }
      assignments.push(slotFor(candidate, "flex-verifier"));
      continue;
    }
    if (authorSlot >= capacity.authorSlots) {
      deferred.push({presentationId: candidate.presentationId, reason: "no free author slot"});
      continue;
    }
    assignments.push(slotFor(candidate, `author-${authorSlot + 1}` as SlotAssignment["slot"]));
    authorSlot += 1;
  }
  return {assignments, deferred};
}

function slotFor(candidate: SchedulerCandidate, slot: SlotAssignment["slot"]): SlotAssignment {
  return {
    presentationId: candidate.presentationId,
    resourceId: candidate.resourceId,
    targetMilestone: candidate.targetMilestone,
    attemptId: `attempt-${candidate.presentationId}-${Date.now()}`,
    slot,
  };
}

// An active batch manifest is never revised in place: capacity changes
// require a successor batch.
export function assertCapacityUnchanged(
  batch: {author_slots: number; flex_verifier_slots: number; status: string},
  desired: {authorSlots: number; flexVerifierSlots: number},
): void {
  if (batch.author_slots === desired.authorSlots && batch.flex_verifier_slots === desired.flexVerifierSlots) {
    return;
  }
  if (batch.status !== "open") {
    throw new Error("capacity changes require a successor batch (this manifest is not open)");
  }
  throw new Error(
    `an active manifest is never revised in place (${batch.author_slots}/${batch.flex_verifier_slots} -> ${desired.authorSlots}/${desired.flexVerifierSlots}); create a successor batch`,
  );
}
