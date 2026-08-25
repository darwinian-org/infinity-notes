import {execFileSync, spawnSync} from "node:child_process";
import {existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {describe, expect, it} from "vitest";

const packageRoot = join(fileURLToPath(new URL("..", import.meta.url)));
const built = join(packageRoot, "dist", "index.js");

function repo(): string {
  const root = mkdtempSync(join(tmpdir(), "bookops-capabilities-"));
  execFileSync("git", ["-C", root, "init", "-q"]);
  writeFileSync(join(root, ".gitignore"), "/.infinity-notes/bookops/\n");
  mkdirSync(join(root, "examples"));
  writeFileSync(join(root, "a.txt"), "a\n");
  execFileSync("git", ["-C", root, "add", "."]);
  execFileSync("git", ["-C", root, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"]);
  return root;
}

function run(cwd: string, ...args: string[]) {
  return spawnSync(process.execPath, [built, ...args], {cwd, encoding: "utf8"});
}

describe("operator capability catalog", () => {
  it("generates top-level help from every supported command family", () => {
    const root = repo();
    try {
      const result = run(root, "--help");
      expect(result.status).toBe(0);
      for (const family of ["runtime", "migrate", "batch", "coordinator", "assignment", "blocker", "checkpoint", "review", "scan", "fleet", "work", "dashboard", "release", "capabilities"]) {
        expect(result.stdout).toMatch(new RegExp(`\\b${family}\\b`));
      }
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("provides read-only help for every family without initializing runtime", () => {
    const root = repo();
    try {
      const before = readdirSync(root).sort();
      for (const family of ["runtime", "migrate", "batch", "coordinator", "assignment", "blocker", "checkpoint", "review", "release"]) {
        const result = run(root, family, "--help");
        expect(result.status, `${family}: ${result.stderr}`).toBe(0);
        expect(result.stdout).toContain(`bookops ${family}`);
      }
      expect(readdirSync(root).sort()).toEqual(before);
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("rejects unknown family subcommands instead of returning a false mutation plan", () => {
    const root = repo();
    try {
      for (const family of ["runtime", "batch", "assignment", "blocker", "checkpoint", "review", "release"]) {
        const result = run(root, family, "definitely-not-a-subcommand");
        expect(result.status, `${family}: ${result.stderr}`).toBe(2);
        expect(result.stdout).toContain(`bookops ${family}`);
      }
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("provides read-only help for projection commands without scanning or writing", () => {
    const root = repo();
    try {
      const before = readdirSync(root).sort();
      for (const command of ["scan", "fleet", "work", "dashboard", "capabilities"]) {
        const result = run(root, command, "--help");
        expect(result.status, `${command}: ${result.stderr}`).toBe(0);
        expect(result.stdout).toContain(`bookops ${command}`);
      }
      expect(readdirSync(root).sort()).toEqual(before);
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("exposes machine-readable capability proof matching CLI help", () => {
    const root = repo();
    try {
      const result = run(root, "capabilities", "--json");
      expect(result.status).toBe(0);
      const capabilities = JSON.parse(result.stdout);
      expect(capabilities.length).toBeGreaterThan(12);
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops runtime audit", cli_exposed: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops runtime audit", status: "operational", integration_tested: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops coordinator run", cli_exposed: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops review verify", cli_exposed: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops review open", status: "operational"}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops review finish", integration_tested: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "bookops release reconcile", cli_exposed: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "release-ops rollback", implemented: true, cli_exposed: true}));
      expect(capabilities).toContainEqual(expect.objectContaining({command: "release-ops curation check", target_task: 11}));
      expect(capabilities.every((entry: {command: string}) => !entry.command.includes("|"))).toBe(true);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("runs runtime audit and repair-history planning without runtime writes", () => {
    const root = repo();
    try {
      const audit = run(root, "runtime", "audit", "--json");
      expect(audit.status).toBe(0);
      expect(JSON.parse(audit.stdout)).toMatchObject({mode: "read-only", unsettled_attempts: 0, blocker_records: 0});
      const repair = run(root, "migrate", "repair-history");
      expect(repair.status).toBe(0);
      expect(JSON.parse(repair.stdout)).toMatchObject({kind: "runtime/history-repair-plan", attempts: []});
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("applies only an exact reviewed runtime reconciliation plan", () => {
    const root = repo();
    const inputs = mkdtempSync(join(tmpdir(), "bookops-runtime-reconcile-"));
    const planPath = join(inputs, "reconcile-plan.json");
    try {
      const planned = run(root, "runtime", "reconcile", "--out", planPath);
      expect(planned.status, planned.stderr).toBe(0);
      expect(existsSync(planPath)).toBe(true);
      expect(JSON.parse(planned.stdout)).toMatchObject({kind: "runtime/reconciliation-plan", apply_required: true});
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
      const applied = run(root, "runtime", "reconcile", "--plan", planPath, "--apply");
      expect(applied.status, applied.stderr).toBe(0);
      expect(JSON.parse(applied.stdout)).toMatchObject({status: "reconciled", unhealthy_chains: []});
    } finally {
      rmSync(root, {recursive: true, force: true});
      rmSync(inputs, {recursive: true, force: true});
    }
  });

  it("requires the exact reviewed history plan at the mutation boundary", () => {
    const root = repo();
    try {
      const result = run(root, "migrate", "repair-history", "--apply");
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/--plan <reviewed-plan\.json>/);
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("exposes read-only status surfaces for batches, assignments, blockers, checkpoints, coordinator, and release", () => {
    const root = repo();
    try {
      const cases: Array<[string[], unknown]> = [
        [["batch", "show", "--id", "missing"], null],
        [["assignment", "show", "--attempt", "missing"], null],
        [["blocker", "list"], []],
        [["checkpoint", "list", "--presentation", "missing"], []],
        [["coordinator", "status"], null],
        [["release", "status"], {configured: false}],
      ];
      for (const [args, expected] of cases) {
        const result = run(root, ...args);
        expect(result.status, `${args.join(" ")}: ${result.stderr}`).toBe(0);
        expect(JSON.parse(result.stdout)).toEqual(expected);
      }
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("rejects loose, duplicate, and incomplete batch inspection options", () => {
    const root = repo();
    try {
      for (const subcommand of ["show", "show-authorization"]) {
        const loose = run(root, "batch", subcommand, "--batch", "missing");
        expect(loose.status).not.toBe(0);
        expect(loose.stderr).toMatch(/unknown batch option.*--batch/i);
        const incomplete = run(root, "batch", subcommand);
        expect(incomplete.status).not.toBe(0);
        expect(incomplete.stderr).toMatch(new RegExp(`batch ${subcommand} requires --id`));
      }
      const duplicate = run(root, "batch", "show", "--id", "missing", "--id", "other");
      expect(duplicate.status).not.toBe(0);
      expect(duplicate.stderr).toMatch(/duplicate batch option.*--id/i);
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("keeps review lifecycle help and empty status read-only while rejecting loose options", () => {
    const root = repo();
    try {
      const status = run(root, "review", "status", "--presentation", "book-a");
      expect(status.status).toBe(0);
      expect(JSON.parse(status.stdout)).toEqual({binding: null, process: null, preview: null});
      const close = run(root, "review", "close", "--presentation", "book-a");
      expect(close.status).toBe(0);
      expect(JSON.parse(close.stdout)).toMatchObject({status: "planned", presentation_id: "book-a"});
      const loose = run(root, "review", "open", "--presentation", "book-a", "--token", "secret");
      expect(loose.status).not.toBe(0);
      expect(loose.stderr).toMatch(/unknown review option.*--token/i);
      expect(loose.stderr).not.toContain("secret");
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("keeps bounded coordinator step and run in read-only plan mode by default", () => {
    const root = repo();
    try {
      for (const args of [["coordinator", "step"], ["coordinator", "run", "--max-ticks", "2"]]) {
        const result = run(root, ...args);
        expect(result.status).toBe(0);
        expect(JSON.parse(result.stdout)).toMatchObject({status: "planned", assignments: []});
      }
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("plans exactly one reviewed canary presentation from an external canonical workspace", () => {
    const root = repo();
    const runtime = join(root, ".infinity-notes", "bookops");
    try {
      mkdirSync(join(runtime, "batches"), {recursive: true});
      mkdirSync(join(runtime, "views"), {recursive: true});
      writeFileSync(join(runtime, "batches", "batch-canary.json"), `${JSON.stringify({
        schema_version: 1, kind: "batch", batch_id: "batch-canary", created_at: "2026-08-25T00:00:00.000Z",
        author_slots: 4, flex_verifier_slots: 1, no_worktrees: true, status: "open", immutable_since: null,
        closed_at: null, closed_by: null, closure_reason: null,
        presentations: ["book-a", "book-b"], authorization_id: null, authorization_sha256: null,
      })}\n`);
      writeFileSync(join(runtime, "views", "fleet-status.json"), `${JSON.stringify({
        schema_version: 1, kind: "view/fleet-status", scanned_at: "2026-08-25T00:00:00.000Z",
        repository_root: root, total_books: 2, milestone_counts: {rendered: 1, null: 1},
        release_milestone_counts: {rendered: 1, null: 1}, scan_duration_ms: 1,
        books: [
          {book: "book-a", milestone: "rendered", blockerMilestone: "decoder-accepted",
            blockerErrors: ["agent decoder verification is required"], releaseMilestone: "rendered",
            releaseBlockerMilestone: "decoder-accepted", releaseBlockerErrors: ["agent decoder verification is required"],
            workspaceRoot: "/private/library/examples/book-a", hasNotes: true, hasManifest: true, manifestSchema: 2},
          {book: "book-b", milestone: null, blockerMilestone: "mapped", blockerErrors: ["map missing"],
            releaseMilestone: null, releaseBlockerMilestone: "mapped", releaseBlockerErrors: ["map missing"],
            workspaceRoot: "/private/library/examples/book-b", hasNotes: false, hasManifest: true, manifestSchema: 2},
        ],
      })}\n`);
      const planned = run(root, "coordinator", "step", "--batch", "batch-canary",
        "--presentation", "book-a");
      expect(planned.status, planned.stderr).toBe(0);
      expect(JSON.parse(planned.stdout).assignments).toEqual([expect.objectContaining({
        presentationId: "book-a", targetMilestone: "decoder-accepted", slot: "flex-verifier",
        agentName: expect.stringMatching(/^book-a-decoder-accepted-[a-f0-9]{8}$/),
        canonicalRoot: "/private/library/examples/book-a",
      })]);
      const repair = run(root, "coordinator", "step", "--batch", "batch-canary",
        "--presentation", "book-a", "--target", "rendered");
      expect(repair.status, repair.stderr).toBe(0);
      expect(JSON.parse(repair.stdout).assignments).toEqual([expect.objectContaining({
        presentationId: "book-a", targetMilestone: "rendered", slot: "author-1",
      })]);
      const unsafeRepair = run(root, "coordinator", "step", "--batch", "batch-canary",
        "--presentation", "book-a", "--target", "mapped");
      expect(unsafeRepair.status).not.toBe(0);
      expect(unsafeRepair.stderr).toMatch(/repair target must equal the current proven milestone/i);
      const outsider = run(root, "coordinator", "step", "--batch", "batch-canary",
        "--presentation", "book-c");
      expect(outsider.status).not.toBe(0);
      expect(outsider.stderr).toMatch(/outside the reviewed batch/);
      const loose = run(root, "coordinator", "step", "--batch", "batch-canary", "--unknown");
      expect(loose.status).not.toBe(0);
      expect(loose.stderr).toMatch(/unknown coordinator option.*--unknown/);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("records reviewed batch authority before creating its exact immutable 4+1 batch", () => {
    const root = repo();
    const inputs = mkdtempSync(join(tmpdir(), "bookops-batch-authority-"));
    const authorizationPath = join(inputs, "authorization.json");
    const batchPath = join(inputs, "batch.json");
    const revocationPath = join(inputs, "revocation.json");
    try {
      writeFileSync(authorizationPath, `${JSON.stringify({
        authorization_id: "authorization-29", batch_id: "batch-29",
        authorized_at: "2026-08-23T00:00:00.000Z",
        effective_from: "2026-08-23T00:00:00.000Z", effective_until: "2026-09-23T00:00:00.000Z",
        authorized_by: "conversation://owner-approval", revocation_state: "not-revoked", revoked_at: null,
        author_identities: ["Human Author"], reviewer_identities: ["Independent Human Reviewer"],
        reviewer_truth: {human_only: true, independent_from_authors: true, synthetic_approvals_prohibited: true},
        public_identity_scan: {required_before_each_release: true, comparison: "tracked-curation-vs-live-catalog", owner_disposition_on_mismatch: true},
        repair_budget_per_presentation: 1, max_parallel_production_releases: 1,
        presentations: ["book-a", "book-b"],
      }, null, 2)}\n`);
      writeFileSync(batchPath, `${JSON.stringify({
        batch_id: "batch-29", created_at: "2026-08-23T00:00:00.000Z",
        author_slots: 4, flex_verifier_slots: 1, no_worktrees: true,
        status: "open", immutable_since: null, presentations: ["book-a", "book-b"],
      }, null, 2)}\n`);

      const planned = run(root, "batch", "authorize", "--input", authorizationPath);
      expect(planned.status).toBe(0);
      expect(JSON.parse(planned.stdout)).toMatchObject({status: "planned", apply_required: true});
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);

      const authorized = run(root, "batch", "authorize", "--input", authorizationPath, "--apply");
      expect(authorized.status, authorized.stderr).toBe(0);
      expect(JSON.parse(authorized.stdout).authorization_sha256).toMatch(/^[a-f0-9]{64}$/);

      const created = run(root, "batch", "create", "--input", batchPath, "--authorization", "authorization-29", "--apply");
      expect(created.status, created.stderr).toBe(0);
      expect(JSON.parse(created.stdout)).toMatchObject({status: "created", batch_id: "batch-29", authorization_id: "authorization-29"});
      const shown = run(root, "batch", "show", "--id", "batch-29");
      expect(JSON.parse(shown.stdout)).toMatchObject({author_slots: 4, flex_verifier_slots: 1,
        no_worktrees: true, authorization_id: "authorization-29"});
      const offlineDispatch = run(root, "coordinator", "step", "--batch", "batch-29",
        "--session", "reviewed-session", "--parent-pane", "pane-1", "--apply");
      expect(offlineDispatch.status).not.toBe(0);
      expect(offlineDispatch.stderr).toMatch(/HERDR_ENV=1/);
      expect(existsSync(join(root, ".infinity-notes", "bookops", "attempts"))).toBe(false);

      writeFileSync(revocationPath, `${JSON.stringify({
        authorization_id: "authorization-29", batch_id: "batch-29",
        revoked_at: "2026-08-23T01:00:00.000Z", revoked_by: "conversation://owner-revocation",
        reason: "Reviewed stop decision for the bounded authoring batch",
      }, null, 2)}\n`);
      const revoked = run(root, "batch", "revoke", "--input", revocationPath, "--apply");
      expect(revoked.status, revoked.stderr).toBe(0);
      expect(JSON.parse(revoked.stdout)).toMatchObject({status: "revoked", authorization_id: "authorization-29"});
      const dispatch = run(root, "coordinator", "step", "--batch", "batch-29",
        "--session", "reviewed-session", "--parent-pane", "pane-1", "--apply");
      expect(dispatch.status).not.toBe(0);
      expect(dispatch.stderr).toMatch(/revoked/);
      const closed = run(root, "batch", "close", "--id", "batch-29",
        "--closed-by", "conversation://owner-closure", "--reason", "bounded cohort stopped", "--apply");
      expect(closed.status, closed.stderr).toBe(0);
      expect(JSON.parse(closed.stdout)).toMatchObject({status: "closed", batch_id: "batch-29"});
    } finally {
      rmSync(root, {recursive: true, force: true});
      rmSync(inputs, {recursive: true, force: true});
    }
  });

  it("rejects batch creation without recorded authority", () => {
    const root = repo();
    const inputs = mkdtempSync(join(tmpdir(), "bookops-batch-unbound-"));
    const batchPath = join(inputs, "batch.json");
    try {
      writeFileSync(batchPath, `${JSON.stringify({
        batch_id: "batch-unbound", created_at: "2026-08-23T00:00:00.000Z",
        author_slots: 4, flex_verifier_slots: 1, no_worktrees: true,
        status: "open", immutable_since: null, presentations: ["book-a"],
      }, null, 2)}\n`);
      const result = run(root, "batch", "create", "--input", batchPath, "--apply");
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/--authorization/);
      expect(existsSync(join(root, ".infinity-notes"))).toBe(false);
    } finally {
      rmSync(root, {recursive: true, force: true});
      rmSync(inputs, {recursive: true, force: true});
    }
  });

  it("quarantines a fenced assignment only from its exact bounded report", async () => {
    const root = repo();
    const runtimeRoot = join(root, ".infinity-notes", "bookops");
    const inputs = mkdtempSync(join(tmpdir(), "bookops-assignment-settle-"));
    const reportPath = join(inputs, "report.json");
    try {
      const {createAttempt, allocateEpoch} = await import("../src/stores/epochs.ts");
      const {acquireResourceLease, makeFencingToken} = await import("../src/stores/leases.ts");
      const attemptId = "attempt-quarantine-1";
      createAttempt(runtimeRoot, {attempt_id: attemptId, resource_id: "book:book-a", batch_id: "batch-a",
        presentation_id: "book-a", purpose: "author-mapped", state: "allocated",
        created_at: "2026-08-23T00:00:00.000Z", settled_at: null});
      const epoch = allocateEpoch(runtimeRoot, {resource_id: "book:book-a", attempt_id: attemptId,
        allocated_at: "2026-08-23T00:00:00.000Z"});
      const token = makeFencingToken({attemptId, epoch});
      acquireResourceLease({runtimeRoot, inspector: {isAlive: () => false, host: () => "test"}, lease: {
        resource_id: "book:book-a", batch_id: "batch-a", presentation_id: "book-a", attempt_id: attemptId,
        epoch, fencing_token_sha256: token, coordinator_instance_id: "coord-cli", herdr: null,
        milestone: "mapped", allowed_root: "examples/book-a", acquired_at: "2026-08-23T00:00:00.000Z",
        expires_at: "2030-08-23T00:00:00.000Z",
      }});
      writeFileSync(reportPath, `${JSON.stringify({attempt_id: attemptId, epoch,
        fencing_token_sha256: token, milestone_claimed: null, commands_run: [], files_changed: [],
        blockers: ["agent reported a bounded mapping failure"]}, null, 2)}\n`);
      const result = run(root, "assignment", "settle", "--attempt", attemptId,
        "--workspace", join(root, "examples", "book-a"), "--report", reportPath,
        "--coordinator", "coord-cli", "--outcome", "quarantined", "--apply");
      expect(result.status, result.stderr).toBe(0);
      expect(JSON.parse(result.stdout)).toMatchObject({status: "quarantined", attempt_id: attemptId});
      expect(JSON.parse(run(root, "assignment", "show", "--attempt", attemptId).stdout).state).toBe("quarantined");
    } finally {
      rmSync(root, {recursive: true, force: true});
      rmSync(inputs, {recursive: true, force: true});
    }
  });

  it("plans and applies a checkpoint restore under a new fenced recovery attempt", async () => {
    const root = repo();
    const runtimeRoot = join(root, ".infinity-notes", "bookops");
    const workspaceRoot = join(root, "examples", "book-restore");
    const inputs = mkdtempSync(join(tmpdir(), "bookops-checkpoint-restore-"));
    const planPath = join(inputs, "restore-plan.json");
    try {
      mkdirSync(join(workspaceRoot, "book-build"), {recursive: true});
      writeFileSync(join(workspaceRoot, "meta.json"), "{\"id\":\"book-restore\"}\n");
      const {createCheckpoint} = await import("../src/checkpoints/checkpoints.ts");
      const {createBatch} = await import("../src/stores/batches.ts");
      createBatch(runtimeRoot, {batch_id: "batch-restore", created_at: "2026-08-23T00:00:00.000Z",
        author_slots: 4, flex_verifier_slots: 1, no_worktrees: true, status: "open",
        immutable_since: null, presentations: ["book-restore"], authorization_id: null,
        authorization_sha256: null});
      const checkpoint = createCheckpoint({runtimeRoot, workspaceRoot, presentationId: "book-restore",
        stage: "source-frozen", restorable: true, operationId: "checkpoint-op",
        createdAt: "2026-08-23T00:00:00.000Z"});
      const planned = run(root, "checkpoint", "restore", "--presentation", "book-restore",
        "--workspace", workspaceRoot, "--checkpoint", checkpoint.checkpointId,
        "--batch", "batch-restore", "--coordinator", "coord-restore", "--out", planPath);
      expect(planned.status, planned.stderr).toBe(0);
      expect(existsSync(planPath)).toBe(true);
      expect(JSON.parse(planned.stdout)).toMatchObject({status: "planned", checkpoint_id: checkpoint.checkpointId});
      const restored = run(root, "checkpoint", "restore", "--presentation", "book-restore",
        "--workspace", workspaceRoot, "--checkpoint", checkpoint.checkpointId,
        "--batch", "batch-restore", "--coordinator", "coord-restore", "--plan", planPath, "--apply");
      expect(restored.status, restored.stderr).toBe(0);
      expect(JSON.parse(restored.stdout)).toMatchObject({status: "restored", presentation_id: "book-restore"});
    } finally {
      rmSync(root, {recursive: true, force: true});
      rmSync(inputs, {recursive: true, force: true});
    }
  });

  it("rehearses a checkpoint into a disposable target without appending runtime history", async () => {
    const root = repo();
    const runtimeRoot = join(root, ".infinity-notes", "bookops");
    const workspaceRoot = join(root, "examples", "book-rehearse");
    const inputs = mkdtempSync(join(tmpdir(), "bookops-checkpoint-rehearse-"));
    const targetRoot = join(inputs, "restored");
    const planPath = join(inputs, "rehearsal-plan.json");
    try {
      mkdirSync(join(workspaceRoot, "book-build"), {recursive: true});
      writeFileSync(join(workspaceRoot, "meta.json"), "{\"id\":\"book-rehearse\"}\n");
      const {createCheckpoint} = await import("../src/checkpoints/checkpoints.ts");
      const checkpoint = createCheckpoint({runtimeRoot, workspaceRoot, presentationId: "book-rehearse",
        stage: "gap-accepted", restorable: true, operationId: "checkpoint-rehearse",
        createdAt: "2026-08-25T00:00:00.000Z"});
      const before = readdirSync(runtimeRoot).sort();
      const planned = run(root, "checkpoint", "rehearse", "--presentation", "book-rehearse",
        "--checkpoint", checkpoint.checkpointId, "--target", targetRoot, "--out", planPath);
      expect(planned.status, planned.stderr).toBe(0);
      expect(JSON.parse(planned.stdout)).toMatchObject({status: "planned", checkpoint_id: checkpoint.checkpointId});
      expect(existsSync(targetRoot)).toBe(false);
      const applied = run(root, "checkpoint", "rehearse", "--presentation", "book-rehearse",
        "--checkpoint", checkpoint.checkpointId, "--target", targetRoot, "--plan", planPath, "--apply");
      expect(applied.status, applied.stderr).toBe(0);
      expect(JSON.parse(applied.stdout)).toMatchObject({status: "rehearsed", checkpoint_id: checkpoint.checkpointId});
      expect(existsSync(join(targetRoot, "meta.json"))).toBe(true);
      expect(readdirSync(runtimeRoot).sort()).toEqual(before);
    } finally {
      rmSync(root, {recursive: true, force: true});
      rmSync(inputs, {recursive: true, force: true});
    }
  });
});
