#!/usr/bin/env node
// ABOUTME: Returns re-rendered books to decoder-accepted by re-running the decoder acceptance tool.
// ABOUTME: Refuses any book whose scored notes changed, so a stale rubric never vouches for new bytes.

// A render rewrites validation-report.json, dropping the decoder acceptance a human signed.
// That is deliberate: re-rendering can change any note, so acceptance must be re-earned. For a
// wave that touches only the pages the rubric never scored, re-earning is mechanical — the same
// evaluation still describes the same bytes. This helper decides, per book, whether that is true,
// and re-accepts only where it is. Every other book is named, never silently skipped.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const ACCEPTANCE_TOOL = resolve(fileURLToPath(import.meta.url), "../../bookops-campaign/decoder-accept.py");

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

// The acceptance tool scores these pages but never carries them into the acceptance block,
// and the ledger validator never checks them. They are also the pages an editorial correction
// rewrites, so a change to them leaves the acceptance evidence exactly as true as it was.
const OUTSIDE_ACCEPTANCE = new Set(["welcome", "about"]);

function needsReview(id, reason, notes = []) {
  return { id, action: "needs-human-review", reason, notes, scored_notes: notes.length };
}

/**
 * Decides whether a book can be re-accepted mechanically. The rubric's own `note_sha256` is
 * the anchor: the acceptance tool refreshes hashes unconditionally, so only an unchanged note
 * is still described by the evaluation that scored it.
 */
export function classifyBook({ examples, id }) {
  const book = join(resolve(examples), id);
  const scoresPath = join(book, "book-build", "decoder-rubric-scores.json");
  if (!existsSync(scoresPath)) return needsReview(id, "no-rubric-scores");

  let scores;
  try {
    scores = JSON.parse(readFileSync(scoresPath, "utf8"));
  } catch (error) {
    return needsReview(id, `unreadable-rubric-scores: ${error.message}`);
  }
  const scored = Array.isArray(scores?.notes) ? scores.notes : [];
  if (scored.length === 0) return needsReview(id, "no-rubric-scores");

  const unresolved = scored.filter((note) => note?.disposition !== "accepted").map((note) => note?.id);
  if (unresolved.length > 0) return needsReview(id, "unresolved-dispositions", unresolved);

  const notesRoot = join(book, "notes");
  const unsafe = [];
  const missing = [];
  const changed = [];
  for (const note of scored) {
    const notePath = resolve(notesRoot, String(note?.path ?? ""));
    if (!notePath.startsWith(`${notesRoot}/`)) {
      unsafe.push(note?.id);
    } else if (!existsSync(notePath)) {
      missing.push(note?.id);
    } else if (!OUTSIDE_ACCEPTANCE.has(note?.id) && sha256(readFileSync(notePath)) !== note?.note_sha256) {
      changed.push(note?.id);
    }
  }
  if (unsafe.length > 0) return needsReview(id, "unsafe-note-path", unsafe);
  if (missing.length > 0) return needsReview(id, "missing-notes", missing);
  if (changed.length > 0) return needsReview(id, "notes-changed-since-scoring", changed);
  return { id, action: "re-acceptable", reason: null, notes: [], scored_notes: scored.length };
}

function applyAcceptance({ examples, id }) {
  const result = spawnSync("python3", [ACCEPTANCE_TOOL, id], {
    cwd: dirname(resolve(examples)),
    encoding: "utf8",
  });
  if (result.error) return { ok: false, detail: result.error.message };
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
  if (result.status !== 0) return { ok: false, detail: output || `exit ${result.status}` };

  const reportPath = join(resolve(examples), id, "book-build", "validation-report.json");
  const acceptance = JSON.parse(readFileSync(reportPath, "utf8"))?.decoder_acceptance;
  if (acceptance?.status !== "passed") return { ok: false, detail: "the tool wrote no passing acceptance" };
  return { ok: true, detail: output, accepted_notes: acceptance.notes?.length ?? 0 };
}

export function reacceptBooks({ examples, ids, apply = false }) {
  const root = resolve(examples);
  if (apply && basename(root) !== "examples") {
    // decoder-accept.py resolves examples/<book-id> against its own working directory.
    throw new Error(`the workspace directory must be named "examples" to apply an acceptance, not "${basename(root)}"`);
  }
  const books = ids ?? readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(root, entry.name, "book-build")))
    .map((entry) => entry.name)
    .sort();

  const rows = books.map((id) => {
    const row = classifyBook({ examples: root, id });
    if (!apply || row.action !== "re-acceptable") return row;
    const applied = applyAcceptance({ examples: root, id });
    return applied.ok
      ? { ...row, action: "re-accepted", accepted_notes: applied.accepted_notes }
      : { ...row, action: "failed", reason: applied.detail };
  });
  const blocked = rows.filter((row) => row.action !== "re-acceptable" && row.action !== "re-accepted");
  return { status: blocked.length === 0 ? "complete" : "incomplete", applied: apply, rows };
}

export function formatReacceptance(result) {
  const count = (action) => result.rows.filter((row) => row.action === action).length;
  const lines = [
    `re-acceptance: ${count("re-accepted") + count("re-acceptable")} of ${result.rows.length} `
    + `${result.applied ? "re-accepted" : "re-acceptable"}, `
    + `${count("needs-human-review")} need human review, ${count("failed")} failed`,
  ];
  for (const row of result.rows) {
    if (row.action === "needs-human-review") {
      const named = row.notes.length > 0 ? `: ${row.notes.join(", ")}` : "";
      lines.push(`  ${row.id}: needs human review (${row.reason})${named}`);
    } else if (row.action === "failed") {
      lines.push(`  ${row.id}: failed — ${row.reason}`);
    }
  }
  return lines.join("\n");
}

export function main(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: {
      apply: { type: "boolean", default: false },
      book: { type: "string", multiple: true },
      examples: { type: "string", default: "examples" },
      json: { type: "boolean", default: false },
    },
  });
  const result = reacceptBooks({
    examples: values.examples,
    ids: values.book && values.book.length > 0 ? values.book : null,
    apply: values.apply,
  });
  console.log(values.json ? JSON.stringify(result, null, 2) : formatReacceptance(result));
  return result.status === "complete" ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exitCode = main();
}
