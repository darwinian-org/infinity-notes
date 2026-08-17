// One deterministic coordinator tick. A tick is a pure ordering shell over
// injected effects: replay operations, inspect ownership, fence ambiguity,
// verify settled work, renew leases, derive the ready queue, dispatch
// authorized work, regenerate projections. Idempotent when nothing external
// changed; a crash after any phase resumes from committed events.
export interface TickEffects {
  reconcileCommittedOperations(): Promise<void> | void;
  inspectOwnershipAndProcesses(): Promise<OwnershipObservation> | OwnershipObservation;
  fenceOrRecoverAmbiguity(observation: OwnershipObservation): Promise<void> | void;
  verifySettledAttempts(): Promise<void> | void;
  renewExactLeases(): Promise<LeaseRenewal[]> | LeaseRenewal[];
  deriveReadyQueue(): Promise<Assignment[]> | Assignment[];
  dispatchAuthorizedWork(assignments: Assignment[]): Promise<void> | void;
  regenerateProjections(): Promise<void> | void;
}

export interface OwnershipObservation {
  liveCoordinators: number;
  ambiguousPriorWriter: boolean;
}

export interface LeaseRenewal {
  resource_id: string;
  renewed_until: string | null;
  reason?: string;
}

export interface Assignment {
  presentation_id: string;
  resource_id: string;
  target_milestone: string;
  attempt_id: string;
  epoch: number;
  slot: "author-1" | "author-2" | "author-3" | "author-4" | "flex-verifier";
}

export interface TickReport {
  phases: string[];
  ownership: OwnershipObservation;
  renewals: LeaseRenewal[];
  assignments: Assignment[];
  mutationStopped: boolean;
}

export const TICK_PHASES = [
  "reconcile-committed-operations",
  "inspect-ownership-and-processes",
  "fence-or-recover-ambiguity",
  "verify-settled-attempts",
  "renew-exact-leases",
  "derive-ready-queue",
  "dispatch-authorized-work",
  "regenerate-projections",
] as const;

export async function runCoordinatorTick(effects: TickEffects): Promise<TickReport> {
  const phases: string[] = [];
  const step = async <T>(name: (typeof TICK_PHASES)[number], action: () => Promise<T> | T): Promise<T> => {
    const result = await action();
    phases.push(name);
    return result;
  };

  await step("reconcile-committed-operations", () => effects.reconcileCommittedOperations());
  const ownership = await step("inspect-ownership-and-processes", () => effects.inspectOwnershipAndProcesses());

  // Mutation stops when two live coordinators or an ambiguous prior writer
  // are observed; read-only diagnostics remain available to the caller.
  const mutationStopped = ownership.liveCoordinators > 1 || ownership.ambiguousPriorWriter;
  if (mutationStopped) {
    await step("regenerate-projections", () => effects.regenerateProjections());
    return {phases, ownership, renewals: [], assignments: [], mutationStopped: true};
  }

  await step("fence-or-recover-ambiguity", () => effects.fenceOrRecoverAmbiguity(ownership));
  await step("verify-settled-attempts", () => effects.verifySettledAttempts());
  const renewals = await step("renew-exact-leases", () => effects.renewExactLeases());
  const assignments = await step("derive-ready-queue", () => effects.deriveReadyQueue());
  await step("dispatch-authorized-work", () => effects.dispatchAuthorizedWork(assignments));
  await step("regenerate-projections", () => effects.regenerateProjections());
  return {phases, ownership, renewals, assignments, mutationStopped: false};
}
