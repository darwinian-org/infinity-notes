// ABOUTME: Integration tests for the epub extraction script.
// ABOUTME: Runs the script as a subprocess and validates JSON output structure.

import { execSync } from "child_process";
import { existsSync } from "fs";
import path from "path";

const SCRIPT_DIR = path.resolve(import.meta.dirname, "..");
const SCRIPT_PATH = path.resolve(import.meta.dirname, "index.ts");
const FIXTURES_DIR = path.resolve(import.meta.dirname, "../test-fixtures");

function runExtract(epubPath: string): {
  stdout: string;
  stderr: string;
  exitCode: number;
} {
  try {
    const args = epubPath ? `"${epubPath}"` : "";
    const stdout = execSync(`npx tsx ${SCRIPT_PATH} ${args}`, {
      encoding: "utf-8",
      cwd: SCRIPT_DIR,
      timeout: 30000,
      stdio: ["pipe", "pipe", "pipe"],
    });
    return { stdout, stderr: "", exitCode: 0 };
  } catch (err: any) {
    return {
      stdout: err.stdout || "",
      stderr: err.stderr || "",
      exitCode: err.status || 1,
    };
  }
}

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  PASS: ${message}`);
    passed++;
  } else {
    console.error(`  FAIL: ${message}`);
    failed++;
  }
}

// Test 1: No arguments
console.log("Test 1: No arguments");
{
  const result = runExtract("");
  assert(result.exitCode !== 0, "exits non-zero with no arguments");
}

// Test 2: Non-existent file
console.log("Test 2: Non-existent file");
{
  const result = runExtract("/tmp/nonexistent-book-12345.epub");
  assert(result.exitCode !== 0, "exits non-zero for missing file");
}

// Test 3: Valid epub produces valid JSON
console.log("Test 3: Valid epub");
{
  const testEpub = path.join(FIXTURES_DIR, "test-book.epub");
  if (!existsSync(testEpub)) {
    console.log("  SKIP: no test-book.epub in test-fixtures/");
  } else {
    const result = runExtract(testEpub);
    assert(result.exitCode === 0, `exits 0 (got ${result.exitCode})`);

    if (result.exitCode === 0) {
      const output = JSON.parse(result.stdout);

      // Metadata
      assert(output.metadata !== undefined, "has metadata");
      assert(
        typeof output.metadata.title === "string" &&
          output.metadata.title.length > 0,
        "has non-empty title"
      );
      assert(Array.isArray(output.metadata.authors), "authors is an array");

      // Chapters
      assert(Array.isArray(output.chapters), "has chapters array");
      assert(output.chapters.length > 0, "has at least one chapter");

      // Chapter shape
      const ch = output.chapters[0];
      assert(typeof ch.index === "number", "chapter has numeric index");
      assert(typeof ch.id === "string", "chapter has string id");
      assert(typeof ch.label === "string", "chapter has label");
      assert(typeof ch.markdown === "string", "chapter has markdown content");

      // Consistency
      assert(
        output.totalChapters === output.chapters.length,
        "totalChapters matches array length"
      );
      assert(typeof output.sourceFile === "string", "has sourceFile");
    }
  }
}

console.log(`\nResults: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
