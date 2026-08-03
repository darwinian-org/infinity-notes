// ABOUTME: Generic: runs audit-quote-integrity over a pruned view (concepts+threads only)
// ABOUTME: Usage: node run-audit.mjs <bookDir> [--release]
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const BOOK = process.argv[2];
if (!BOOK) { console.error("usage: run-audit.mjs <bookDir> [--release]"); process.exit(2); }
const BUILD = path.join(BOOK, "book-build");
const REPO = path.resolve(BOOK, "..", "..");
const AUDIT = path.join(REPO, "scripts", "book-rewrite", "audit-quote-integrity.mjs");
const { auditBook } = await import(pathToFileURL(AUDIT).href);

const release = process.argv.includes("--release");
const tmp = mkdtempSync(path.join(os.tmpdir(), "bk-audit-"));
try {
  mkdirSync(path.join(tmp, "notes"), { recursive: true });
  cpSync(path.join(BOOK, "meta.json"), path.join(tmp, "meta.json"));
  for (const d of ["concepts", "threads"]) { const s = path.join(BOOK, "notes", d); if (existsSync(s)) cpSync(s, path.join(tmp, "notes", d), { recursive: true }); }
  symlinkSync(BUILD, path.join(tmp, "book-build"));
  const rep = auditBook({ bookDir: tmp, release });
  const hard = rep.issues.filter((i) => i.severity === "failure");
  for (const i of hard.slice(0, 40)) console.log(`FAILURE ${i.id} ${i.detail}`);
  console.log(`Audited ${rep.quoteCount} quote blocks: ${rep.hardFailures.length} hard failures, ${rep.unresolvedWarnings.length} unresolved warnings.`);
  process.exitCode = rep.hardFailures.length || (release && rep.unresolvedWarnings.length) ? 1 : 0;
} finally { rmSync(tmp, { recursive: true, force: true }); }
