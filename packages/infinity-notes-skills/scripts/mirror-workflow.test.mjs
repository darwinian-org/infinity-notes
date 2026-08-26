// ABOUTME: Locks the GitHub mirror workflow to dry-run and fast-forward-only safety contracts.
// ABOUTME: Prevents credentials or force-push behavior from leaking into pull-request rehearsal.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const packageRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repositoryRoot = resolve(packageRoot, "..", "..");
const workflowPath = resolve(repositoryRoot, ".github", "workflows", "sync-infinity-notes-skills.yml");

test("mirror workflow rehearses pull requests without push credentials", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const dryRunJob = workflow.match(/\n  dry-run:[\s\S]*?\n  publish:/)?.[0] ?? "";

  assert.match(workflow, /pull_request:/);
  assert.match(dryRunJob, /permissions:\n      contents: read/);
  assert.match(dryRunJob, /sync:mirror -- --target .* --apply/);
  assert.doesNotMatch(dryRunJob, /MIRROR_PUSH_TOKEN|git push/);
});

test("mirror workflow publishes only a non-empty validated diff with a normal push", async () => {
  const workflow = await readFile(workflowPath, "utf8");
  const publishJob = workflow.match(/\n  publish:[\s\S]*$/)?.[0] ?? "";

  assert.match(publishJob, /INFINITY_NOTES_SKILLS_MIRROR_TOKEN/);
  assert.match(publishJob, /sync:mirror -- --target .* --apply/);
  assert.match(publishJob, /git diff --cached --quiet/);
  assert.match(publishJob, /source \$\{GITHUB_SHA\}/);
  assert.match(publishJob, /git push origin HEAD:main/);
  assert.doesNotMatch(publishJob, /--force|-f\s+origin/);
});
