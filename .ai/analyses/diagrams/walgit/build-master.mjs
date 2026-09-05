// ABOUTME: Builds one self-contained master HTML that inlines every delivered Walgit diagram with a table of contents.
// ABOUTME: Each diagram is embedded through an iframe srcdoc so its own viewer, themes, and exports keep working offline.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const sections = [
  ["cl0350_walgit_system_map.architecture", "Runtime system map", 760, "Every component, which network it lives in, and the three paths: contributor write, owner publish, reader."],
  ["cl0350_walgit_trust_boundaries.architecture", "Identity, credentials, and trust boundaries", 700, "Who holds which credential, where the contributor bearer is swapped for the hop credential, and which keys reach the bucket."],
  ["cl0350_walgit_contributor_push.sequence", "A contributor push through the edge", 760, "Ref discovery, the spooled push, policy enforcement at Walgit, and the objects landing in R2."],
  ["cl0350_walgit_publication_workflow.workflow", "From packet to live: the owner publication runbook", 1500, "Packet to live across the contributor, operator, reviewer, and production lanes, with the three fail-closed exits. This one scrolls inside its frame."],
  ["cl0350_walgit_runner_release.sequence", "A runner release to production", 760, "Custody re-fetch, lock, upload, activate, the Pages marker check, the live matrix, and closure."],
  ["cl0350_walgit_content_dataflow.dataflow", "Where book content lives and how it reaches ohmybeliefs.com", 760, "Bytes at each step: packet, walgit/ store, custody, release layer, pointer, Worker, Pages, plus the preservation tier."],
  ["cl0350_walgit_release_lifecycle.lifecycle", "A release's lifecycle: six records, three exits", 1150, "The six-record rail, the held-lock incident and resume, abort, and post-activation rollback. This one scrolls inside its frame."],
];

const escapeAttr = (html) => html.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const nav = sections.map(([id, title]) => `<li><a href="#${id}">${title}</a></li>`).join("\n");
const body = sections.map(([id, title, height, blurb]) => {
  const html = readFileSync(join(here, `${id}.html`), "utf8");
  return `<section id="${id}">
  <h2>${title}</h2>
  <p>${blurb} <a class="standalone" href="./${id}.html">Open standalone</a> · <a class="standalone" href="./${id}.json">Source</a></p>
  <iframe title="${title}" loading="lazy" style="height:${height}px" srcdoc="${escapeAttr(html)}"></iframe>
</section>`;
}).join("\n");

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Walgit architecture: master diagram set</title>
<style>
  :root { color-scheme: light dark; --bg: #0b1020; --fg: #e6e9f2; --muted: #9aa3b8; --line: #263049; --accent: #7cc4ff; }
  @media (prefers-color-scheme: light) { :root { --bg: #f7f8fb; --fg: #101523; --muted: #5b6478; --line: #d8dde8; --accent: #0b63c4; } }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.5 -apple-system, "Segoe UI", Inter, sans-serif; background: var(--bg); color: var(--fg); display: grid; grid-template-columns: 280px 1fr; }
  nav { position: sticky; top: 0; height: 100vh; overflow: auto; padding: 24px 20px; border-right: 1px solid var(--line); }
  nav h1 { font-size: 16px; margin: 0 0 6px; }
  nav .sub { color: var(--muted); font-size: 12px; margin-bottom: 18px; }
  nav ol { padding-left: 20px; margin: 0; }
  nav li { margin: 8px 0; }
  nav a, section a { color: var(--accent); text-decoration: none; }
  nav a:hover, section a:hover { text-decoration: underline; }
  main { padding: 24px 32px 80px; max-width: 1500px; }
  section { margin: 0 0 56px; scroll-margin-top: 16px; }
  h2 { font-size: 22px; margin: 0 0 6px; }
  p { color: var(--muted); margin: 0 0 12px; }
  iframe { width: 100%; border: 1px solid var(--line); border-radius: 10px; background: white; }
  .intro p { color: var(--fg); max-width: 900px; }
  table { border-collapse: collapse; font-size: 14px; margin: 8px 0 12px; }
  td, th { border: 1px solid var(--line); padding: 6px 10px; text-align: left; }
  .standalone { font-size: 13px; }
</style>
</head>
<body>
<nav>
  <h1>Walgit architecture</h1>
  <div class="sub">Program I350 · seven Archify diagrams · facts as of 2026-09-05</div>
  <ol>
    <li><a href="#intro">The one-paragraph picture</a></li>
    ${nav}
  </ol>
</nav>
<main>
<section id="intro" class="intro">
  <h2>The one-paragraph picture</h2>
  <p>Walgit is a private Git server whose repositories live as objects in an R2 bucket, not on a disk. Contributors push a book packet to it through a locked-down public edge, one repository per book. Nothing a reader sees is served from Walgit. Publishing is an owner-only job that re-fetches the exact reviewed commit, rebuilds the public bytes from it, uploads them as a new immutable release layer under the reader prefix in R2, and flips one pointer. Readers on ohmybeliefs.com hit a Cloudflare Pages frontend that calls a Cloudflare Worker, and the Worker reads that pointer and those layers.</p>
  <table>
    <tr><th>Books served</th><td>146</td><th>Packets in books/</th><td>86</td></tr>
    <tr><th>Records in preserved/</th><td>60</td><th>Release layers</th><td>48 (47 with pre-chain records)</td></tr>
    <tr><th>Worker version</th><td>25b72560</td><th>Pages deployment</th><td>f19a70d4</td></tr>
  </table>
  <p>Each diagram below is the complete delivered artifact: switch theme, pan and zoom, search, play the guided views, or export from inside its frame. Use the standalone links for a full window.</p>
</section>
${body}
</main>
</body>
</html>
`;
const out = join(here, "cl0350_walgit_architecture_master.html");
writeFileSync(out, page);
console.log(`wrote ${out} (${page.length} bytes, ${sections.length} diagrams)`);
