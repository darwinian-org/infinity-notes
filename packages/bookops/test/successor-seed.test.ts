import {describe, expect, it} from "vitest";
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {buildSuccessorSeed} from "../src/migrations/seed.ts";
import type {MigrationProposal} from "../src/migrations/contracts.ts";

const evidence = {metadata_present: true, manifest_schema: 2, manifest_stage: "finalized", handoff_schema: null,
  handoff_status: null, alias_target: null, nested_presentations: [], catalog_ids_missing_locally: [], malformed_artifacts: []};

describe("successor migration seed", () => {
  it("retains existing identities, registers the cohort, and excludes already-recorded aggregate cases", () => {
    const runtime = mkdtempSync(join(tmpdir(), "bookops-seed-"));
    try {
      mkdirSync(join(runtime, "registry/books"), {recursive: true});
      mkdirSync(join(runtime, "registry/external"), {recursive: true});
      mkdirSync(join(runtime, "blockers"), {recursive: true});
      for (const id of ["existing", "nested-en", "nested-ko"]) writeFileSync(join(runtime, `registry/books/${id}.json`), "{}\n");
      writeFileSync(join(runtime, "registry/external/__external_catalog__.json"), "{}\n");
      writeFileSync(join(runtime, "blockers/identity.json"), JSON.stringify({presentation_id: "alias", resolver_class: "human-identity-resolution"}));
      const proposal: MigrationProposal = {schema_version: 1, kind: "migration/proposal", generated_at: "now", repository_fingerprint: "f", presentations: [
        {presentation_id: "existing", disposition_proposed: "canonical-v2", evidence},
        {presentation_id: "new-book", disposition_proposed: "canonical-v2", evidence},
        {presentation_id: "nested", disposition_proposed: "nested-multilingual", evidence: {...evidence, nested_presentations: ["nested/en", "nested/ko"]}},
        {presentation_id: "alias", disposition_proposed: "duplicate-identity-alias", evidence},
        {presentation_id: "__external_catalog__", disposition_proposed: "external-live-only", evidence},
      ]};
      const seed = buildSuccessorSeed({proposal, runtimeRoot: runtime, cohortIds: ["new-book"],
        reviewedBy: "conversation://owner-approval", reviewedAt: "2026-08-23T00:00:00.000Z"});
      expect(seed.entries.map((entry) => [entry.presentation_id, entry.decision])).toEqual([
        ["existing", "retain-existing"], ["new-book", "register-canonical"], ["nested", "exclude"],
        ["alias", "exclude"], ["__external_catalog__", "exclude"],
      ]);
    } finally { rmSync(runtime, {recursive: true, force: true}); }
  });

  it("fails closed instead of guessing a decision for an unknown unregistered presentation", () => {
    const runtime = mkdtempSync(join(tmpdir(), "bookops-seed-"));
    try {
      const proposal: MigrationProposal = {schema_version: 1, kind: "migration/proposal", generated_at: "now", repository_fingerprint: "f",
        presentations: [{presentation_id: "unknown", disposition_proposed: "canonical-v2", evidence}]};
      expect(() => buildSuccessorSeed({proposal, runtimeRoot: runtime, cohortIds: [], reviewedBy: "owner",
        reviewedAt: "2026-08-23T00:00:00.000Z"})).toThrow(/no reviewed successor rule/i);
    } finally { rmSync(runtime, {recursive: true, force: true}); }
  });
});
