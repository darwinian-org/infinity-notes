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
  ...["doctor", "status"].map((leaf) => defineCapability({command: `bookops ${leaf}`, domain: "runtime", summary: leaf === "doctor" ? "Read-only private-runtime diagnosis" : "Read-only runtime identity and initialization state", implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 2})),
  defineCapability({command: "bookops version", domain: "runtime", summary: "Report the BookOps implementation version", implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 2}),
  ...["doctor", "audit", "repair", "reconcile", "import"].map((leaf) => defineCapability({command: `bookops runtime ${leaf}`, domain: "runtime", summary: `${leaf} the private runtime boundary and durable history`, implemented: true, cli_exposed: true, integration_tested: ["doctor", "audit", "reconcile", "import"].includes(leaf), live_canary: false, target_task: leaf === "import" ? 13 : 4})),
  ...["scan", "fleet", "work", "dashboard", "capabilities"].map((leaf) => defineCapability({command: `bookops ${leaf}`, domain: "views", summary: `${leaf} canonical evidence and disposable operating projections`, implemented: true, cli_exposed: true, integration_tested: leaf === "scan" || leaf === "capabilities", live_canary: false, target_task: leaf === "scan" || leaf === "capabilities" ? 4 : 8})),
  ...["propose", "seed", "apply", "adopt", "repair-history"].map((leaf) => defineCapability({command: `bookops migrate ${leaf}`, domain: "migration", summary: `${leaf} registry or migration history under reviewed authority`, implemented: true, cli_exposed: true, integration_tested: leaf !== "repair-history", live_canary: false, target_task: leaf === "repair-history" ? 4 : leaf === "seed" ? 13 : 3})),
  ...["packet", "record", "verify", "apply-gap"].map((leaf) => defineCapability({command: `bookops review ${leaf}`, domain: "authoring", summary: `${leaf} a hash-bound human review decision`, implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: leaf === "apply-gap" ? 14 : 6})),
  ...["open", "status", "close", "finish"].map((leaf) => defineCapability({command: `bookops review ${leaf}`, domain: "authoring", summary: `${leaf} the focused local review workbench lifecycle`, implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 14})),
  ...["authorize", "create", "show", "show-authorization", "revoke", "close"].map((leaf) => defineCapability({command: `bookops batch ${leaf}`, domain: "coordination", summary: `${leaf} immutable authoring authority and capacity`, implemented: true, cli_exposed: true, integration_tested: ["authorize", "create", "show", "show-authorization", "revoke", "close"].includes(leaf), live_canary: false, target_task: leaf === "authorize" || leaf === "revoke" ? 16 : 4})),
  ...["run", "step", "status"].map((leaf) => defineCapability({command: `bookops coordinator ${leaf}`, domain: "coordination", summary: `${leaf} bounded scheduling and HerdR dispatch`, implemented: true, cli_exposed: true, integration_tested: leaf === "status", live_canary: false, target_task: 8})),
  ...["show", "settle"].map((leaf) => defineCapability({command: `bookops assignment ${leaf}`, domain: "coordination", summary: `${leaf} one fenced attempt`, implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 4})),
  ...["list", "resolve"].map((leaf) => defineCapability({command: `bookops blocker ${leaf}`, domain: "runtime", summary: `${leaf} blockers against fresh evidence`, implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 4})),
  ...["list", "restore"].map((leaf) => defineCapability({command: `bookops checkpoint ${leaf}`, domain: "runtime", summary: `${leaf} verified state under a new epoch`, implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 4})),
  defineCapability({command: "bookops checkpoint create", domain: "runtime", summary: "Create a manifest-last checkpoint over approved roots", implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 14}),
  defineCapability({command: "bookops checkpoint rehearse", domain: "runtime", summary: "Restore a verified checkpoint into an absent disposable tree without runtime history", implemented: true, cli_exposed: true, integration_tested: true, live_canary: false, target_task: 14}),
  ...["reconcile", "status"].map((leaf) => defineCapability({command: `bookops release ${leaf}`, domain: "release", summary: `${leaf} immutable remote closure in BookOps`, implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 4})),
  ...["plan", "begin", "apply", "verify-target", "activate", "verify-pages", "verify-live", "close", "rollback", "abort-before-apply", "status"].map((leaf) => defineCapability({command: `release-ops ${leaf}`, domain: "release", summary: `${leaf} one Worker-authoritative immutable release transition`, implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: leaf === "plan" || leaf === "begin" || leaf === "apply" ? 9 : 10})),
  defineCapability({command: "release-ops curation check", domain: "release", summary: "Compare tracked and live catalog identities with reviewed owner decisions", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 11}),
  defineCapability({command: "verify:production", domain: "release", summary: "Run explicit credentialed curation, identity, UI, asset, and chat verification", implemented: true, cli_exposed: true, integration_tested: false, live_canary: false, target_task: 11}),
];
