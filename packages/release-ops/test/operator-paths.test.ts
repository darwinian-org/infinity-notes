import {describe, expect, it} from "vitest";
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {operatorWorkingDirectory, resolveOperatorPath} from "../src/operator-paths.ts";
import {materializeWorkspaceReleaseInput} from "../src/workspace-builder.ts";
import {loadProductionVerifyConfig} from "../src/production-verify.ts";

describe("root-script operator paths", () => {
  it("resolves relative arguments from pnpm INIT_CWD instead of the package directory", () => {
    expect(operatorWorkingDirectory({INIT_CWD: "/reviewed/repo"}, "/reviewed/repo/packages/release-ops"))
      .toBe("/reviewed/repo");
    expect(resolveOperatorPath(".ai/tasks/input.json", {INIT_CWD: "/reviewed/repo"},
      "/reviewed/repo/packages/release-ops")).toBe("/reviewed/repo/.ai/tasks/input.json");
  });

  it("materializes a relative canonical workspace against the invocation root", () => {
    const invocationRoot = mkdtempSync(join(tmpdir(), "release-operator-root-"));
    try {
      const bookRoot = join(invocationRoot, "examples", "book-a");
      mkdirSync(join(bookRoot, "notes"), {recursive: true});
      mkdirSync(join(bookRoot, "book-build"), {recursive: true});
      writeFileSync(join(bookRoot, "meta.json"), JSON.stringify({id: "book-a", title: "Book A", authors: ["Author"], description: "Description"}));
      writeFileSync(join(bookRoot, "notes", "Welcome.md"), "# Welcome\n\nA sufficiently clear public note.\n");
      writeFileSync(join(bookRoot, "book-build", "image-manifest.json"), JSON.stringify({schema_version: 1, files: []}));
      const materialized = materializeWorkspaceReleaseInput({schema_version: 1, release_id: "release-1",
        release_type: "addition", book_id: "book-a", book_root: "examples/book-a",
        target_prefix: "books/_releases/release-1/books"}, {baseDirectory: invocationRoot});
      expect(materialized.book_id).toBe("book-a");
    } finally { rmSync(invocationRoot, {recursive: true, force: true}); }
  });

  it("loads a relative production config from the invocation root and absolutizes repo_root", () => {
    const invocationRoot = mkdtempSync(join(tmpdir(), "release-production-root-"));
    try {
      mkdirSync(join(invocationRoot, ".ai", "tasks"), {recursive: true});
      const configPath = join(invocationRoot, ".ai", "tasks", "verify.json");
      writeFileSync(configPath, JSON.stringify({repo_root: ".", worker_url: "https://worker.test",
        frontend_url: "https://pages.test", reviewed_commit_sha: "a".repeat(40), book_id: "book-a",
        shelf_label: "Shelf", representative_routes: ["/"], required_screenshot_routes: ["/"],
        asset_paths: [], search_terms: [], chat_prompt: "question", screenshot_evidence_path: "screens.json"}));
      const loaded = loadProductionVerifyConfig(".ai/tasks/verify.json", invocationRoot);
      expect(loaded.repo_root).toBe(invocationRoot);
    } finally { rmSync(invocationRoot, {recursive: true, force: true}); }
  });
});
