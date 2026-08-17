// ABOUTME: Generates Infinity Notes books from synthesized section JSON + a book config.
// ABOUTME: Accepts rich schema (key_examples, why_it_matters, structured points) and emits nexus-quality notes.

import { mkdirSync, writeFileSync, rmSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// Utility helpers (exported for tests)
// ---------------------------------------------------------------------------

export function escapeSnippet(s) {
  return (s || "").replace(/"/g, "'");
}

export function fmArray(set) {
  return "[" + [...set].sort((a, b) => a - b).join(", ") + "]";
}

// Resolve a list of related names against the known concept and thread maps,
// dropping unknowns and excluding the note itself.
export function resolveRelated(names, concepts, threads, selfName) {
  const resolved = [];
  const seen = new Set();
  for (const name of names) {
    if (name === selfName || seen.has(name)) continue;
    if (concepts.has(name) || threads.has(name)) {
      resolved.push(name);
      seen.add(name);
    }
  }
  return resolved;
}

// ---------------------------------------------------------------------------
// Source reference builders (exported for tests)
// ---------------------------------------------------------------------------

// Build source refs for a concept. Prefers chapter descriptions extracted from
// key_examples[].chapter_ref; falls back to config labels.
export function buildConceptSourceRefs(c, CFG) {
  if (!c.chapters || !c.chapters.size) return "";
  const descByChapter = {};
  for (const ex of c.key_examples || []) {
    if (!ex.chapter_ref) continue;
    const m = ex.chapter_ref.match(/^Chapter (\d+):/);
    if (m) {
      const ch = parseInt(m[1]);
      // strip ", on ..." suffix to get just "Chapter N: Title"
      if (!descByChapter[ch]) {
        descByChapter[ch] = ex.chapter_ref.replace(/,\s*on.*$/, "");
      }
    }
  }
  const lines = [...c.chapters].sort((a, b) => a - b).map((ch) => {
    const label = descByChapter[ch] || CFG.labels[String(ch)] || `Chapter ${ch}`;
    return `- ${label}`;
  });
  return `\n## Source References\n\n${lines.join("\n")}\n`;
}

// Build source refs for a thread. Prefers chapter descriptions from structured
// points[].chapter_ref; falls back to config labels.
export function buildThreadSourceRefs(t, CFG) {
  if (!t.chapters || !t.chapters.size) return "";
  const descByChapter = {};
  for (const p of t.points || []) {
    if (typeof p !== "object" || !p.chapter_ref) continue;
    const m = p.chapter_ref.match(/^Chapter (\d+):/);
    if (m) {
      const ch = parseInt(m[1]);
      if (!descByChapter[ch]) {
        descByChapter[ch] = p.chapter_ref.replace(/,\s*on.*$/, "");
      }
    }
  }
  const lines = [...t.chapters].sort((a, b) => a - b).map((ch) => {
    const label = descByChapter[ch] || CFG.labels[String(ch)] || `Chapter ${ch}`;
    return `- ${label}`;
  });
  return `\n## Source References\n\n${lines.join("\n")}\n`;
}

// ---------------------------------------------------------------------------
// Note emitters (exported for tests)
// ---------------------------------------------------------------------------

export function emitConceptNote(c, allConcepts, allThreads, CFG) {
  let body =
    `---\ntitle: "${c.name}"\nsnippet: "${escapeSnippet(c.snippet)}"\ntype: "concept"\n` +
    `source_chapter: ${fmArray(c.chapters)}\n---\n# ${c.name}\n\n${c.synthesis}\n`;

  const examples = c.key_examples || [];
  if (examples.length > 0) {
    body += `\n## Key Examples\n`;
    for (const ex of examples) {
      body += `\n**${ex.label}**\n\n${ex.setup}\n`;
      if (ex.quote && ex.quote.trim()) {
        body += `\n> ${ex.quote}\n>\n> — ${ex.chapter_ref}\n`;
      }
    }
  } else {
    // Fallback: warn and use old-style single quote if present
    console.warn(`WARNING: concept "${c.name}" has no key_examples — using fallback`);
    body += `\n## Key Examples\n`;
    if (c.quote && c.quote.trim()) {
      body += `\n> ${c.quote}\n>\n> — *${CFG.meta.title}*\n`;
    }
  }

  if (c.why_it_matters && c.why_it_matters.trim()) {
    body += `\n## Why It Matters\n\n${c.why_it_matters}\n`;
  } else {
    // Fallback: warn and use flat related links
    console.warn(`WARNING: concept "${c.name}" has no why_it_matters — using fallback`);
    const related = resolveRelated(c.related || [], allConcepts, allThreads, c.name);
    if (related.length > 0) {
      body += `\n## Related Notes\n\n${related.map((r) => `- [[${r}]]`).join("\n")}\n`;
    }
  }

  body += buildConceptSourceRefs(c, CFG);
  return body;
}

export function emitThreadNote(t, allConcepts, allThreads, CFG) {
  let fm =
    `---\ntitle: "${t.name}"\nsnippet: "${escapeSnippet(t.snippet)}"\ntype: "thread"\n`;
  if (t.parent) fm += `parent: "${t.parent}"\n`;
  if (t.chapters && t.chapters.size) fm += `source_chapter: ${fmArray(t.chapters)}\n`;
  fm += `---\n# ${t.name}\n\n${t.claim}\n\n## The Argument\n\n`;

  for (let i = 0; i < (t.points || []).length; i++) {
    const p = t.points[i];
    if (typeof p === "string") {
      // Legacy flat string — from config root/part threads
      fm += `${i + 1}. ${p}\n`;
    } else {
      // Rich structured point from synthesis agent
      const validLinks = (p.concept_links || []).filter(
        (l) => allConcepts.has(l) || allThreads.has(l)
      );
      const linkPrefix = validLinks.map((l) => `[[${l}]]`).join(", ");
      fm += `${i + 1}. **${p.label}**\n`;
      if (linkPrefix) {
        fm += `   ${linkPrefix} — ${p.text}\n`;
      } else {
        fm += `   ${p.text}\n`;
      }
      if (p.quote && p.quote.trim()) {
        fm += `\n   > ${p.quote}\n   >\n   > — ${p.chapter_ref}\n`;
      }
      fm += "\n";
    }
  }

  if (t.children && t.children.length) {
    fm += `\n## Sub-threads\n\n${t.children.map((c) => `- [[${c}]]`).join("\n")}\n`;
  }

  fm += buildThreadSourceRefs(t, CFG);
  return fm;
}

// ---------------------------------------------------------------------------
// File system helpers
// ---------------------------------------------------------------------------

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : e.name.endsWith(".md") ? [p] : [];
  });
}

// ---------------------------------------------------------------------------
// Main entry point (only when invoked as a script)
// ---------------------------------------------------------------------------

const isMain =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isMain) {
  const [, , configPath] = process.argv;
  if (!configPath) {
    console.error("Usage: node gen-book.mjs <path/to/book-config.json>");
    process.exit(1);
  }

  const CFG = JSON.parse(readFileSync(configPath, "utf8"));
  const SECTIONS_DIR = CFG.sectionsDir;
  const BOOK_DIR = CFG.bookDir;
  const NOTES = join(BOOK_DIR, "notes");

  const ALIASES = CFG.aliases || {};
  const cn = (name) => ALIASES[name] || name;
  const tn = (name) => name.replace(/,/g, "").replace(/\s+/g, " ").trim();

  // Chapter-number → part thread name
  const chapterToPart = {};
  for (const p of CFG.parts || []) {
    for (const ch of p.chapters) chapterToPart[ch] = p.name;
  }

  // Load section JSONs
  const sections = readdirSync(SECTIONS_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(SECTIONS_DIR, f), "utf8")));

  // --- Build concepts map (merge by canonical name) ---
  const concepts = new Map();
  function addConcept(c) {
    const name = cn(c.name);
    const ex = concepts.get(name);
    if (ex) {
      if (!ex.synthesis && c.synthesis) ex.synthesis = c.synthesis;
      if ((!ex.key_examples || !ex.key_examples.length) && c.key_examples && c.key_examples.length)
        ex.key_examples = c.key_examples;
      if (!ex.why_it_matters && c.why_it_matters) ex.why_it_matters = c.why_it_matters;
      if (!ex.quote && c.quote) ex.quote = c.quote;
      for (const r of c.related || []) ex.related.push(r);
      for (const ch of c.source_chapters || c.chapters || []) ex.chapters.add(ch);
      return;
    }
    concepts.set(name, {
      name,
      snippet: c.snippet,
      synthesis: c.synthesis || "",
      key_examples: c.key_examples || [],
      why_it_matters: c.why_it_matters || "",
      quote: c.quote || "",
      related: [...(c.related || [])],
      chapters: new Set(c.source_chapters || c.chapters || []),
    });
  }
  for (const s of sections) for (const c of s.concepts || []) addConcept(c);

  // --- Build threads map ---
  const threads = new Map();
  function addThread(t, { parent, chapters, claim, points, snippet, uses }) {
    threads.set(tn(t), {
      name: tn(t),
      snippet,
      claim,
      points: points || [],
      uses: uses || [],
      chapters: new Set(chapters || []),
      parent: parent ? tn(parent) : null,
      children: [],
    });
  }
  // Root thread from config
  addThread(CFG.root.name, {
    parent: null,
    chapters: [],
    claim: CFG.root.claim,
    points: CFG.root.points || [],
    snippet: CFG.root.snippet,
    uses: CFG.root.uses_concepts || [],
  });
  // Part threads from config
  for (const p of CFG.parts || []) {
    addThread(p.name, {
      parent: CFG.root.name,
      chapters: p.chapters,
      claim: p.claim,
      points: p.points || [],
      snippet: p.snippet,
      uses: p.uses_concepts || [],
    });
  }
  // Chapter-level threads from section JSONs
  for (const s of sections) {
    for (const t of s.threads || []) {
      const firstCh = (t.source_chapters || t.chapters || [])[0];
      const parent = t.parent || chapterToPart[firstCh] || CFG.root.name;
      addThread(t.name, {
        parent,
        chapters: t.source_chapters || t.chapters || [],
        claim: t.claim,
        points: t.points || [],
        snippet: t.snippet,
        uses: t.uses_concepts || [],
      });
    }
  }
  // Wire children
  for (const t of threads.values()) {
    if (t.parent) {
      const p = threads.get(t.parent);
      if (!p) throw new Error(`Thread "${t.name}" has unknown parent "${t.parent}"`);
      p.children.push(t.name);
    }
  }

  // --- Emit files ---
  // Delete only generated outputs — never book-build/ (sections, config) or notes/source/
  for (const sub of ["concepts", "threads"]) {
    const d = join(NOTES, sub);
    if (existsSync(d)) rmSync(d, { recursive: true, force: true });
  }
  // About.md is always regenerated below; Welcome.md is user-written (Phase 5) and must survive.
  const aboutPath = join(NOTES, "About.md");
  if (existsSync(aboutPath)) rmSync(aboutPath);
  mkdirSync(join(NOTES, "concepts"), { recursive: true });
  mkdirSync(join(NOTES, "threads"), { recursive: true });
  mkdirSync(join(BOOK_DIR, "book-build"), { recursive: true });

  for (const c of concepts.values()) {
    writeFileSync(
      join(NOTES, "concepts", `${c.name}.md`),
      emitConceptNote(c, concepts, threads, CFG)
    );
  }

  for (const t of threads.values()) {
    writeFileSync(
      join(NOTES, "threads", `${t.name}.md`),
      emitThreadNote(t, concepts, threads, CFG)
    );
  }

  // About.md
  const conceptList = [...concepts.keys()].sort();
  writeFileSync(
    join(NOTES, "About.md"),
    `---\ntitle: "About These Notes"\nsnippet: "Source, method, and navigation notes for ${CFG.meta.title}"\n---\n# About These Notes\n\n## Source\n\n${CFG.aboutSource}\n\n## Method\n\nThe book was ingested with the \`capture-epub\` skill and refined into notes with the \`author-notes\` skill. Each chapter was read and synthesized into reusable concept notes and argument threads in original words; only short attributed quotations are reproduced. No verbatim chapter text is included.\n\n## Concept Coverage\n\n${conceptList.map((c) => `- [[${c}]]`).join("\n")}\n`
  );

  // meta.json
  writeFileSync(join(BOOK_DIR, "meta.json"), JSON.stringify(CFG.meta, null, 2) + "\n");

  // README.md
  const root = tn(CFG.root.name);
  writeFileSync(
    join(BOOK_DIR, "README.md"),
    `# ${CFG.meta.title}\n\nAn example Infinity Notes book produced with the Infinity Notes skills.\n\n## Contents\n\n- ${concepts.size} concept notes (\`notes/concepts/\`)\n- ${threads.size} argument threads (\`notes/threads/\`), rooted at [[${root}]]\n- \`Welcome.md\` and \`About These Notes\` for navigation and provenance\n\n## Provenance and copyright\n\nThe notes are original synthesis written in our own words, with only short attributed quotations. No verbatim chapter text from the source is committed.\n`
  );

  // upload.sh
  writeFileSync(
    join(BOOK_DIR, "upload.sh"),
    `#!/bin/bash\nset -euo pipefail\n\nBOOK_ID="\${1:-${CFG.meta.id}}"\nBUCKET="\${INFINITY_NOTES_BUCKET:-carto-captures}"\nR2_PREFIX="\${INFINITY_NOTES_R2_PREFIX:-infinity-notes/books}"\nWORKER_URL="\${INFINITY_NOTES_WORKER_URL:-https://infinity-notes-api.dev-726.workers.dev}"\n\necho "Uploading meta.json..."\nwrangler r2 object put --remote "$BUCKET/$R2_PREFIX/$BOOK_ID/meta.json" --file meta.json\n\necho "Uploading notes..."\nfind notes -name '*.md' ! -path 'notes/source/*' | while read -r file; do\n  key="$R2_PREFIX/$BOOK_ID/$file"\n  wrangler r2 object put --remote "$BUCKET/$key" --file "$file"\ndone\n\necho "Triggering rebuild..."\ncurl -X POST "$WORKER_URL/api/books/$BOOK_ID/rebuild"\n\necho "Done."\n`
  );

  // welcome-context.json for Phase 5 Welcome-writing agent
  const rootThread = threads.get(root);
  function buildTree(name) {
    const t = threads.get(name);
    if (!t) return { name };
    return { name, children: (t.children || []).map(buildTree) };
  }
  writeFileSync(
    join(BOOK_DIR, "book-build", "welcome-context.json"),
    JSON.stringify(
      {
        meta: CFG.meta,
        welcomeBlurb: CFG.welcomeBlurb,
        rootThread: root,
        threadTree: buildTree(root),
        conceptCount: concepts.size,
        threadCount: threads.size,
      },
      null,
      2
    ) + "\n"
  );

  // --- Internal graph validation ---
  const noteNames = new Set(["Welcome", "About", ...concepts.keys(), ...threads.keys()]);
  const errors = [];
  const adjacency = new Map();
  for (const f of walk(NOTES).filter((f) => !f.includes("/source/"))) {
    const content = readFileSync(f, "utf8");
    const self = f.split("/").pop().replace(/\.md$/, "");
    const links = [...content.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]);
    adjacency.set(self, new Set(links));
    if (links.length === 0) errors.push(`Note "${self}" has no outgoing links`);
    for (const l of links) {
      if (!noteNames.has(l)) errors.push(`Broken link [[${l}]] in "${self}"`);
    }
  }
  const roots = [...threads.values()].filter((t) => !t.parent);
  if (roots.length !== 1) errors.push(`Expected 1 root thread, found ${roots.length}`);

  // Orphan check requires Welcome.md — skip with a notice if Phase 5 hasn't run yet
  const welcomeExists = existsSync(join(NOTES, "Welcome.md"));
  if (welcomeExists) {
    const seen = new Set();
    const stack = ["Welcome"];
    while (stack.length) {
      const n = stack.pop();
      if (seen.has(n)) continue;
      seen.add(n);
      for (const t of adjacency.get(n) || []) stack.push(t);
    }
    for (const n of noteNames) if (!seen.has(n)) errors.push(`Orphan: "${n}" not reachable from Welcome`);
  }

  console.log(`Generated: ${concepts.size} concepts, ${threads.size} threads.`);
  if (errors.length) {
    console.error(`\nVALIDATION ERRORS (${errors.length}):`);
    for (const e of errors.slice(0, 40)) console.error(`  ✘ ${e}`);
    process.exit(1);
  }
  if (!welcomeExists) {
    console.log(`⚠  Welcome.md not yet written — run Phase 5 to create it, then re-run gen-book.mjs --validate.`);
  } else {
    console.log(`✓ Graph valid: all links resolve, no orphans, single root, every note links out.`);
  }
}
