// ABOUTME: Validates section JSON files against the rich-schema requirements for Infinity Notes books.
// ABOUTME: Checks structural conformance, inline link minimums, and required sections; exits non-zero on failure.

import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const INLINE_LINK_RE = /\[\[([^\]]+)\]\]/g;
const ATTRIBUTION_RE = /^.+, on .+/;

function countLinks(str) {
  return [...(str || "").matchAll(INLINE_LINK_RE)].length;
}

function validateConceptFile(filePath, errors) {
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (e) {
    errors.push(`${filePath}: JSON parse error — ${e.message}`);
    return;
  }

  const { concepts = [], threads = [] } = parsed;

  for (const c of concepts) {
    const loc = `${filePath} concept "${c.name}"`;

    if (!c.name || typeof c.name !== "string") {
      errors.push(`${loc}: missing or invalid "name"`);
      continue;
    }
    if (!c.snippet) errors.push(`${loc}: missing "snippet"`);
    if (!c.synthesis) {
      errors.push(`${loc}: missing "synthesis"`);
    } else if (countLinks(c.synthesis) < 2) {
      errors.push(`${loc}: synthesis has fewer than 2 [[inline links]] (found ${countLinks(c.synthesis)})`);
    }

    if (!Array.isArray(c.key_examples) || c.key_examples.length === 0) {
      errors.push(`${loc}: "key_examples" must be a non-empty array`);
    } else {
      for (const ex of c.key_examples) {
        const exLoc = `${loc} example "${ex.label}"`;
        if (!ex.label) errors.push(`${exLoc}: missing "label"`);
        if (!ex.setup) errors.push(`${exLoc}: missing "setup"`);
        if (!ex.quote) errors.push(`${exLoc}: missing "quote" (at least one verbatim quote is required)`);
        if (!ex.chapter_ref || !ATTRIBUTION_RE.test(ex.chapter_ref)) {
          errors.push(`${exLoc}: "chapter_ref" must match 'Chapter N: Title, on description' (got "${ex.chapter_ref}")`);
        }
      }
    }

    if (!c.why_it_matters) {
      errors.push(`${loc}: missing "why_it_matters"`);
    } else if (countLinks(c.why_it_matters) < 2) {
      errors.push(`${loc}: why_it_matters has fewer than 2 [[inline links]] (found ${countLinks(c.why_it_matters)})`);
    }

    if (!Array.isArray(c.source_chapters) || c.source_chapters.length === 0) {
      errors.push(`${loc}: "source_chapters" must be a non-empty array`);
    }
  }

  for (const t of threads) {
    const loc = `${filePath} thread "${t.name}"`;

    if (!t.name || typeof t.name !== "string") {
      errors.push(`${loc}: missing or invalid "name"`);
      continue;
    }
    if (!t.snippet) errors.push(`${loc}: missing "snippet"`);
    if (!t.claim) errors.push(`${loc}: missing "claim"`);

    if (!Array.isArray(t.points) || t.points.length === 0) {
      errors.push(`${loc}: "points" must be a non-empty array`);
    } else {
      for (const p of t.points) {
        if (typeof p === "string") {
          errors.push(`${loc}: point is a legacy string — section JSONs must use rich object schema`);
          continue;
        }
        const pLoc = `${loc} point "${p.label}"`;
        if (!p.label) errors.push(`${pLoc}: missing "label"`);
        if (!p.text) {
          errors.push(`${pLoc}: missing "text"`);
        } else if (countLinks(p.text) < 1) {
          errors.push(`${pLoc}: text has no [[inline links]] (≥1 required)`);
        }
        if (!Array.isArray(p.concept_links)) {
          errors.push(`${pLoc}: "concept_links" must be an array`);
        }
        if (p.quote === undefined || p.quote === null) {
          errors.push(`${pLoc}: "quote" must be present (use empty string if unavailable)`);
        }
        if (!p.chapter_ref || !ATTRIBUTION_RE.test(p.chapter_ref)) {
          errors.push(`${pLoc}: "chapter_ref" must match 'Chapter N: Title, on description' (got "${p.chapter_ref}")`);
        }
      }
    }

    if (!Array.isArray(t.source_chapters) || t.source_chapters.length === 0) {
      errors.push(`${loc}: "source_chapters" must be a non-empty array`);
    }
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error("Usage: node validate-book.mjs <section.json> [section2.json ...] [--dir <dir>]");
    process.exit(1);
  }

  const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--dir") {
      const dir = resolve(args[++i]);
      for (const f of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
        files.push(join(dir, f));
      }
    } else {
      files.push(resolve(args[i]));
    }
  }

  const errors = [];
  for (const f of files) validateConceptFile(f, errors);

  if (errors.length === 0) {
    console.log(`✓ ${files.length} file(s) validated — no errors.`);
    process.exit(0);
  } else {
    console.error(`\nVALIDATION ERRORS (${errors.length}):\n`);
    for (const e of errors) console.error(`  ✘ ${e}`);
    process.exit(1);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
