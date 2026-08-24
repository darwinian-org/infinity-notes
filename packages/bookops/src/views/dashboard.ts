import {mkdirSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import type {FleetScanResult} from "./fleet-scan.ts";
import type {WorkItem, WorkQueue} from "./work-queue.ts";

export interface DashboardRuntimeSummary {
  registeredPresentations: number;
  blockerRecords: number;
  unsettledAttempts: number;
  cohortSize: number;
  cohortRegistered: number;
  cohortMappingBlocked: number;
}

const PRIORITIES: Record<number, {label: string; color: string}> = {
  1: {label: "P1 · Release", color: "var(--green)"}, 2: {label: "P2 · Near release", color: "var(--mint)"},
  3: {label: "P3 · High", color: "var(--blue)"}, 4: {label: "P4 · Medium", color: "var(--amber)"},
  5: {label: "P5 · Review", color: "var(--muted)"}, 6: {label: "P6 · Migration", color: "var(--orange)"},
  7: {label: "P7 · Onboarding", color: "var(--violet)"}, 8: {label: "P8 · Investigate", color: "var(--red)"},
};

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function milestoneBar(counts: Record<string, number>): string {
  const order = ["release-eligible", "private-authoring-complete", "decoder-accepted", "rendered", "sections-authored", "graph-approved", "gap-accepted", "mapped", "null"];
  const colors: Record<string, string> = {"release-eligible": "var(--green)", "private-authoring-complete": "var(--mint)", "decoder-accepted": "var(--mint)", rendered: "var(--blue)", "sections-authored": "var(--blue)", "graph-approved": "var(--violet)", "gap-accepted": "var(--amber)", mapped: "var(--amber)", null: "var(--red)"};
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0) || 1;
  const present = order.filter((name) => (counts[name] ?? 0) > 0);
  const segments = present.map((name) => `<i style="width:${((counts[name]! / total) * 100).toFixed(1)}%;background:${colors[name]}" title="${esc(name === "null" ? "no milestone" : name)}: ${counts[name]}"></i>`).join("");
  const legend = present.map((name) => `<span><b style="background:${colors[name]}"></b>${esc(name === "null" ? "no milestone" : name.replace(/-/g, " "))} <strong>${counts[name]}</strong></span>`).join("");
  return `<div class="milestone-bar">${segments}</div><div class="milestone-legend">${legend}</div>`;
}

function workCard(item: WorkItem): string {
  const priority = PRIORITIES[item.priority] ?? PRIORITIES[8]!;
  const finding = item.first_error
    ? `\n    <p class="finding" title="${esc(item.first_error)}">${esc(item.first_error)}</p>`
    : "";
  return `<article class="work-card" data-type="${item.type}" data-priority="${item.priority}" data-action="${item.action_status}" data-search="${esc(`${item.book} ${item.description}`.toLowerCase())}" style="--accent:${priority.color}">
    <header><span class="priority">${priority.label}</span><span class="type">${esc(item.type_label)}</span></header>
    <h3>${esc(item.description)}</h3>
    <div class="state">${item.current_milestone ? `<span>draft <strong>${esc(item.current_milestone)}</strong></span>` : `<span>draft <strong>none</strong></span>`}${item.blocker_milestone ? `<span>next gate <strong>${esc(item.blocker_milestone)}</strong></span>` : ""}<span>action <strong>${esc(item.action_status)}</strong></span></div>${finding}
    <footer><div><small>Skill</small><code>${esc(item.skill)}</code></div><div><small>Verify · read-only</small><code>${esc(item.verify_command)}</code></div><div><small>Report</small><code>${esc(item.report_command)}</code></div></footer>
  </article>`;
}

export function renderDashboard({fleetScan, workQueue, generatedAt = new Date().toISOString(), runtimeSummary, sourceCommit, evidenceSha256}: {
  fleetScan: FleetScanResult;
  workQueue: WorkQueue;
  generatedAt?: string;
  runtimeSummary?: DashboardRuntimeSummary;
  sourceCommit?: string;
  evidenceSha256?: string;
}): string {
  const releaseEligible = fleetScan.books.filter((book) => book.releaseMilestone === "release-eligible" || book.milestone === "release-eligible").length;
  const noMilestone = fleetScan.books.filter((book) => book.milestone === null).length;
  const blockedAtNextGate = fleetScan.books.filter((book) => book.blockerMilestone !== null).length;
  const scanAgeMinutes = Math.max(0, Math.floor((Date.parse(generatedAt) - Date.parse(fleetScan.scanned_at)) / 60_000));
  const stale = scanAgeMinutes > 60;
  const cards = workQueue.items.map(workCard).join("\n");
  const runtime = runtimeSummary ?? {registeredPresentations: 0, blockerRecords: 0, unsettledAttempts: 0, cohortSize: 0, cohortRegistered: 0, cohortMappingBlocked: 0};

  return `<!doctype html>
<html lang="en" data-generated-at="${esc(generatedAt)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BookOps Control Room — Work Queue Dashboard</title>
<style>
:root{--paper:#f1eee5;--card:#faf8f1;--ink:#18211e;--muted:#68736e;--line:#cfd4cb;--green:#287a54;--mint:#267d72;--blue:#416b91;--amber:#9a6a17;--orange:#aa573d;--violet:#675493;--red:#ae403b;--mono:"SFMono-Regular",Consolas,"Liberation Mono",monospace;--sans:Avenir,"Avenir Next",Segoe UI,sans-serif;--serif:Iowan Old Style,Palatino,Georgia,serif}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:var(--sans);line-height:1.5}.shell{width:min(1420px,calc(100% - 36px));margin:auto}.mast{padding:42px 0 26px;border-bottom:1px solid var(--line);display:grid;grid-template-columns:1fr auto;gap:30px}.eyebrow,.section-label{font:700 10px var(--mono);letter-spacing:.15em;text-transform:uppercase;color:var(--mint)}h1{font:500 clamp(40px,6vw,72px)/.98 var(--serif);letter-spacing:-.045em;margin:10px 0 14px}.lede{font:16px/1.55 var(--serif);color:var(--muted);max-width:700px;margin:0}.freshness{align-self:end;border:1px solid var(--line);background:var(--card);padding:14px 16px;min-width:280px;font:11px/1.7 var(--mono)}.freshness strong{display:block}.freshness.stale{border-color:var(--red);box-shadow:inset 4px 0 var(--red)}.notice{margin:18px 0 0;border:1px solid var(--red);background:#f4e3df;padding:12px 14px;font:12px var(--mono)}.metrics{display:grid;grid-template-columns:repeat(6,1fr);gap:1px;background:var(--line);border:1px solid var(--line);margin:24px 0}.metric{background:var(--card);padding:16px;min-height:86px}.metric span{display:block;font:9px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}.metric strong{font:500 30px var(--serif)}.split{display:grid;grid-template-columns:1.4fr 1fr;gap:18px;margin:20px 0 30px}.panel{background:var(--card);border:1px solid var(--line);padding:18px}.panel h2{font:500 26px var(--serif);margin:5px 0 15px}.milestone-bar{height:14px;display:flex;background:#e2e3dc;border:1px solid var(--line)}.milestone-bar i{display:block}.milestone-legend{display:flex;gap:12px;flex-wrap:wrap;margin-top:10px}.milestone-legend span{font:10px var(--mono);color:var(--muted)}.milestone-legend b{display:inline-block;width:8px;height:8px;margin-right:5px}.milestone-legend strong{color:var(--ink)}.cohort-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:1px;background:var(--line)}.cohort-grid div{background:var(--paper);padding:13px}.cohort-grid strong{display:block;font:500 24px var(--serif)}.cohort-grid span{font:9px var(--mono);text-transform:uppercase;color:var(--muted)}.queue{padding-bottom:45px}.queue-head{display:flex;justify-content:space-between;align-items:end;gap:20px;margin-bottom:16px}.queue h2{font:500 30px var(--serif);margin:5px 0 0}.filters{display:flex;gap:8px;flex-wrap:wrap}.filters input,.filters select{border:1px solid var(--line);background:var(--card);padding:9px 10px;color:var(--ink);font:11px var(--mono)}.queue-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(390px,1fr));gap:12px}.work-card{border:1px solid var(--line);border-top:4px solid var(--accent);background:var(--card);padding:15px;min-width:0}.work-card[hidden]{display:none}.work-card header{display:flex;justify-content:space-between;gap:12px;font:9px var(--mono);text-transform:uppercase;letter-spacing:.08em}.priority{color:var(--accent)}.type{color:var(--muted)}.work-card h3{font:600 14px/1.4 var(--sans);margin:12px 0}.state{display:flex;gap:6px;flex-wrap:wrap}.state span{border:1px solid var(--line);padding:4px 6px;font:9px var(--mono);color:var(--muted)}.state strong{color:var(--ink)}.finding{font:10px/1.45 var(--mono);background:#f3e5e2;color:#873a34;padding:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.work-card footer{border-top:1px solid var(--line);margin-top:12px;padding-top:10px;display:grid;gap:8px}.work-card footer div{min-width:0}.work-card small{display:block;font:8px var(--mono);text-transform:uppercase;color:var(--muted);margin-bottom:2px}.work-card code{display:block;overflow:auto;font:10px/1.5 var(--mono);white-space:nowrap}.provenance{border-top:1px solid var(--line);padding:20px 0 35px;font:10px/1.6 var(--mono);color:var(--muted)}
@media(max-width:900px){.mast{grid-template-columns:1fr}.metrics{grid-template-columns:repeat(3,1fr)}.split{grid-template-columns:1fr}.queue-head{align-items:stretch;flex-direction:column}.filters{display:grid;grid-template-columns:1fr 1fr}.shell{width:min(100% - 24px,1420px)}}@media(max-width:560px){.metrics{grid-template-columns:1fr 1fr}.queue-grid{grid-template-columns:1fr}.filters{grid-template-columns:1fr}}
</style></head><body>
<header class="shell mast"><div><span class="eyebrow">Infinity Notes · Private operations · Current evidence</span><h1>BookOps Control Room</h1><p class="lede">A truthful operating view of canonical workspaces, release-mode readiness, private runtime health, and the next safe action for each book.</p>${stale ? `<div class="notice" role="alert">Snapshot is stale. Refresh the fleet scan before acting; do not trust frozen cache-age labels.</div>` : ""}</div><aside class="freshness ${stale ? "stale" : "current"}"><span>Generation started</span><strong>${esc(generatedAt)}</strong><span>Canonical scan</span><strong>${esc(fleetScan.scanned_at)}</strong><span>Age at generation</span><strong>${scanAgeMinutes} minutes · ${stale ? "STALE" : "CURRENT"}</strong></aside></header>
<main class="shell"><section class="metrics" aria-label="Fleet and runtime metrics"><div class="metric"><span>Workspaces</span><strong>${fleetScan.total_books}</strong></div><div class="metric"><span>Release eligible</span><strong>${releaseEligible}</strong></div><div class="metric"><span>No milestone</span><strong>${noMilestone}</strong></div><div class="metric"><span>Blocked at next gate</span><strong>${blockedAtNextGate}</strong></div><div class="metric"><span>Runtime blockers</span><strong>${runtime.blockerRecords}</strong></div><div class="metric"><span>Unsettled attempts</span><strong>${runtime.unsettledAttempts}</strong></div></section>
<section class="split"><article class="panel"><span class="section-label">Draft milestone distribution</span><h2>Where the fleet has arrived</h2>${milestoneBar(fleetScan.milestone_counts)}</article><article class="panel"><span class="section-label">29-book cohort</span><h2>Political philosophy intake</h2><div class="cohort-grid"><div><strong>${runtime.cohortSize}</strong><span>Cohort</span></div><div><strong>${runtime.cohortRegistered}</strong><span>Registered</span></div><div><strong>${runtime.cohortMappingBlocked}</strong><span>Mapping blocked</span></div></div><p class="lede">Registration requires a reviewed successor migration. Adoption is never presented as registration.</p></article></section>
<section class="queue"><div class="queue-head"><div><span class="section-label">One synthesized next action per workspace</span><h2>Work queue · <span id="visible-count">${workQueue.total_items}</span> / ${workQueue.total_items}</h2></div><div class="filters"><input id="search" type="search" placeholder="Search books" aria-label="Search books"><select id="type-filter" aria-label="Filter work type"><option value="all">All work types</option>${Object.keys(workQueue.by_type).sort().map((type) => `<option value="${esc(type)}">${esc(type)} · ${workQueue.by_type[type]}</option>`).join("")}</select><select id="action-filter" aria-label="Filter action status"><option value="all">All action states</option><option value="ready">Ready</option><option value="human-gated">Human gated</option><option value="blocked">Blocked</option></select></div></div><div class="queue-grid" id="queue-grid">${cards}</div></section></main>
<footer class="shell provenance">Generated projection; not an authority. Source commit: <code>${esc(sourceCommit ?? "unbound")}</code>. Evidence SHA-256: <code>${esc(evidenceSha256 ?? "unbound")}</code>. Editorial truth: canonical workspaces + <code>derive-milestone.mjs</code>. Operational truth: private BookOps registry, attempts, blockers, leases, and observations. Refresh explicitly with <code>pnpm bookops fleet --refresh</code>, then regenerate this view.</footer>
<script>(()=>{const cards=[...document.querySelectorAll(".work-card")],search=document.getElementById("search"),type=document.getElementById("type-filter"),action=document.getElementById("action-filter"),count=document.getElementById("visible-count");function filter(){const q=search.value.trim().toLowerCase();let visible=0;for(const card of cards){const show=(!q||card.dataset.search.includes(q))&&(type.value==="all"||card.dataset.type===type.value)&&(action.value==="all"||card.dataset.action===action.value);card.hidden=!show;if(show)visible++;}count.textContent=String(visible)}for(const control of [search,type,action])control.addEventListener("input",filter)})();</script>
</body></html>`;
}

export function writeDashboard({html, outputPath}: {html: string; outputPath: string}): void {
  mkdirSync(join(outputPath, ".."), {recursive: true});
  writeFileSync(outputPath, html, {encoding: "utf8", mode: 0o600});
}
