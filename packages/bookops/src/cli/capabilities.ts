export type CapabilityStatus = "operational" | "code-ready" | "planned" | "deferred";

export interface OperatorCapability {
  command: string;
  domain: "runtime" | "migration" | "authoring" | "coordination" | "release" | "views";
  summary: string;
  implemented: boolean;
  cli_exposed: boolean;
  integration_tested: boolean;
  live_canary: boolean;
  deprecated: boolean;
  target_task: number;
  status: CapabilityStatus;
}

function defineCapability(
  value: Omit<OperatorCapability, "status" | "deprecated"> & {deprecated?: boolean},
): OperatorCapability {
  const deprecated = value.deprecated ?? false;
  const status: CapabilityStatus = deprecated
    ? "deferred"
    : value.cli_exposed && value.integration_tested
      ? "operational"
      : value.implemented
        ? "code-ready"
        : "planned";
  return {...value, deprecated, status};
}

// This is the tracked evidence catalog for generated operator documentation.
// A capability is operational only when a supported CLI entry and a non-fake
// integration test both exist. Live proof is reported separately.
export const BOOKOPS_CAPABILITIES: readonly OperatorCapability[] = [
  defineCapability({command: "bookops doctor", domain: "runtime", summary: "Read-only private-runtime diagnosis", implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 2}),
  defineCapability({command: "bookops status", domain: "runtime", summary: "Read-only runtime identity and initialization state", implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 2}),
  defineCapability({command: "bookops runtime audit", domain: "runtime", summary: "Audit modes, Git boundary, chains, and unsettled history", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 4}),
  defineCapability({command: "bookops runtime repair", domain: "runtime", summary: "Plan and apply non-destructive runtime repair", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 4}),
  defineCapability({command: "bookops scan", domain: "views", summary: "Observe one canonical workspace", implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 4}),
  defineCapability({command: "bookops fleet", domain: "views", summary: "Derive draft and release fleet observations", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 8}),
  defineCapability({command: "bookops work", domain: "views", summary: "Generate evidence-bound next actions", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 8}),
  defineCapability({command: "bookops dashboard", domain: "views", summary: "Generate the internal operating view", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 8}),
  defineCapability({command: "bookops migrate propose", domain: "migration", summary: "Build a read-only inventory proposal", implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 3}),
  defineCapability({command: "bookops migrate apply", domain: "migration", summary: "Apply a reviewed, drift-checked seed", implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 3}),
  defineCapability({command: "bookops migrate adopt", domain: "migration", summary: "Verify an already registered baseline", implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 3}),
  defineCapability({command: "bookops migrate repair-history", domain: "migration", summary: "Quarantine unsettled history without renumbering", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 4}),
  defineCapability({command: "bookops review packet|record|verify", domain: "authoring", summary: "Prepare and verify hash-bound human decisions", implemented: false, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 6}),
  defineCapability({command: "bookops batch create|show|close", domain: "coordination", summary: "Authorize immutable authoring capacity", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 4}),
  defineCapability({command: "bookops coordinator run|step|status", domain: "coordination", summary: "Own, schedule, dispatch, and reconcile work", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 8}),
  defineCapability({command: "bookops assignment show|settle", domain: "coordination", summary: "Inspect or terminally settle one attempt", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 4}),
  defineCapability({command: "bookops blocker list|resolve", domain: "runtime", summary: "Resolve blockers from fresh passing evidence", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 4}),
  defineCapability({command: "bookops checkpoint list|restore", domain: "runtime", summary: "Restore verified state under a new epoch", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 4}),
  defineCapability({command: "release-ops plan|begin|apply", domain: "release", summary: "Review, bind, and upload one immutable target", implemented: true, cli_exposed: false, integration_tested: false, live_canary: false, target_task: 9}),
  defineCapability({command: "release-ops verify-target|activate", domain: "release", summary: "Worker-verify bytes and conditionally activate", implemented: true, cli_exposed: false, integration_tested: false, live_canary: false, target_task: 10}),
  defineCapability({command: "release-ops verify-pages|verify-live|close", domain: "release", summary: "Bind deployment and live evidence before closure", implemented: true, cli_exposed: false, integration_tested: false, live_canary: false, target_task: 10}),
  defineCapability({command: "release-ops rollback|abort-before-apply", domain: "release", summary: "Restore and prove rollback-verified closure", implemented: false, cli_exposed: false, integration_tested: false, live_canary: false, target_task: 10}),
  defineCapability({command: "bookops release reconcile|status", domain: "release", summary: "Accept immutable remote closure into BookOps", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 4}),
];
