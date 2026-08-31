// Read-only shadow scanner. Observes the canonical milestone state of a
// presentation by executing the repository's canonical predicates, and
// returns a candidate gate observation. Scanning never writes: no
// generators, renderers, approval helpers, observation stores, events,
// leases, or handoff writes are touched.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { canonicalJson } from "../evidence/fingerprint.ts";
import { GATE_CATALOG, validatorBundleFingerprint } from "./gate-catalog.ts";

export interface MilestoneReport {
  book: string;
  release: boolean;
  milestone: string | null;
  first_blocker: {milestone: string; errors: string[]} | null;
}

export interface ScanRunner {
  (input: {book: string; release: boolean}): {report: MilestoneReport | null; failed: boolean; detail?: string};
}

export function deriveMilestoneRunner(repositoryRoot: string): ScanRunner {
  const script = `${repositoryRoot}/scripts/booklib/derive-milestone.mjs`;
  return ({book, release}) => {
    const result = spawnSync(process.execPath, [script, ...(release ? ["--release"] : []), "--json", book], {
      encoding: "utf8",
    });
    if (result.status === 2 || !result.stdout.trim()) {
      return {report: null, failed: true, detail: result.stderr.trim() || "derive-milestone produced no report"};
    }
    return {report: JSON.parse(result.stdout) as MilestoneReport, failed: false};
  };
}

export interface ScanResult {
  schema_version: 1;
  kind: "observation/gate";
  observation_id: string;
  presentation_id: string;
  gate_id: string;
  canonical_workspace: string;
  artifact_fingerprint: string;
  validator_bundle_fingerprint: string;
  execution_environment_fingerprint: string;
  authority_bindings_fingerprint: string;
  external_state_fingerprint: null;
  checked_at: string;
  valid_until: null;
  status: "passed" | "failed";
  proven_milestone: string | null;
  findings: {code: string; detail: string}[];
}

export interface ScanInput {
  repositoryRoot: string;
  presentationId: string;
  workspaceRoot: string;
  runner?: ScanRunner;
  now?: () => string;
  release?: boolean;
}

export function scanPresentation({
  repositoryRoot, presentationId, workspaceRoot,
  runner = deriveMilestoneRunner(repositoryRoot),
  now = () => new Date().toISOString(),
  release = false,
}: ScanInput): ScanResult {
  const {report, failed, detail} = runner({book: workspaceRoot, release});
  let milestone: string | null = null;
  let blocker: {milestone: string; errors: string[]} | null = null;
  let findings: {code: string; detail: string}[] = [];
  if (failed || report === null) {
    findings = [{code: "scan-error", detail: detail ?? "canonical predicate execution failed"}];
  } else {
    milestone = report.milestone;
    blocker = report.first_blocker;
    findings = (blocker?.errors ?? []).map((error) => ({
      code: `first-blocker:${blocker!.milestone}`,
      detail: error,
    }));
  }
  const gateId = milestone ?? blocker?.milestone ?? "mapped";
  const gate = GATE_CATALOG.find((definition) => definition.gateId === gateId) ?? GATE_CATALOG[0]!;
  // The canonical workspace is recorded relative to the repository root.
  const relativeWorkspace = workspaceRoot.startsWith(`${repositoryRoot}/`)
    ? workspaceRoot.slice(repositoryRoot.length + 1)
    : workspaceRoot.replace(/^[A-Za-z]:[\\/]/, "").split(/[\\/]/).slice(-2).join("/");
  const observation = {
    schema_version: 1 as const,
    kind: "observation/gate" as const,
    presentation_id: presentationId,
    gate_id: gate.gateId,
    canonical_workspace: relativeWorkspace,
    artifact_fingerprint: createHash("sha256").update(canonicalJson({
      milestone,
      blocker: blocker === null ? null : {milestone: blocker.milestone},
    })).digest("hex"),
    validator_bundle_fingerprint: validatorBundleFingerprint(repositoryRoot, gate),
    execution_environment_fingerprint: createHash("sha256")
      .update(`${process.version}:${process.platform}:${process.arch}`)
      .digest("hex"),
    authority_bindings_fingerprint: createHash("sha256")
      .update(canonicalJson(gate.invalidationInputs))
      .digest("hex"),
    external_state_fingerprint: null,
    checked_at: now(),
    valid_until: null,
    proven_milestone: milestone,
    status: (failed || (blocker !== null && milestone === null && blocker.milestone === "mapped" && findings.length > 0)
      ? "failed"
      : blocker === null ? "passed" : "failed") as "passed" | "failed",
    findings,
  };
  const observationId = createHash("sha256")
    .update(canonicalJson(observation))
    .digest("hex");
  return {...observation, observation_id: observationId};
}
