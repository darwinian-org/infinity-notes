// Dashboard HTML renderer: reads the fleet scan and work queue, produces
// an actionable board that any AI worker can read to discover pending
// tasks, understand what to do, and verify completion. The dashboard is
// always regenerable — it stores nothing, computes everything.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { FleetScanResult } from "./fleet-scan.ts";
import type { WorkQueue, WorkItem } from "./work-queue.ts";

const PRIORITY_LABELS: Record<number, {label: string; color: string}> = {
  1: {label: "P1 · Deploy", color: "var(--validated)"},
  2: {label: "P2 · Near-release", color: "var(--primary)"},
  3: {label: "P3 · High", color: "var(--secondary)"},
  4: {label: "P4 · Medium", color: "var(--evidence)"},
  5: {label: "P5 · Low", color: "var(--ink-3)"},
  6: {label: "P6 · Migration", color: "var(--alternative)"},
  7: {label: "P7 · Onboarding", color: "var(--shared)"},
  8: {label: "P8 · Investigate", color: "var(--critical)"},
};

function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function milestoneBar(counts: Record<string, number>): string {
  const order = [
    "release-eligible",
    "private-authoring-complete",
    "decoder-accepted",
    "rendered",
    "sections-authored",
    "graph-approved",
    "gap-accepted",
    "mapped",
    "null",
  ];
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  const colors: Record<string, string> = {
    "release-eligible": "var(--validated)",
    "private-authoring-complete": "var(--primary)",
    "decoder-accepted": "var(--primary)",
    "rendered": "var(--secondary)",
    "sections-authored": "var(--secondary)",
    "graph-approved": "var(--secondary)",
    "gap-accepted": "var(--evidence)",
    "mapped": "var(--evidence)",
    "null": "var(--critical)",
  };
  const segments = order
    .filter((m) => counts[m] > 0)
    .map((m) => {
      const pct = ((counts[m] / total) * 100).toFixed(1);
      const color = colors[m] ?? "var(--ink-3)";
      const label = m === "null" ? "blocked" : m.replace(/-/g, " ");
      return `<div class="bar-seg" style="width:${pct}%;background:${color}" title="${esc(label)}: ${counts[m]}"></div>`;
    })
    .join("");
  const legend = order
    .filter((m) => counts[m] > 0)
    .map((m) => {
      const color = colors[m] ?? "var(--ink-3)";
      const label = m === "null" ? "blocked" : m.replace(/-/g, " ");
      return `<span class="legend-item"><i style="background:${color}"></i>${esc(label)} (${counts[m]})</span>`;
    })
    .join("");
  return `<div class="milestone-bar">${segments}</div><div class="milestone-legend">${legend}</div>`;
}

function workCard(item: WorkItem): string {
  const priorityInfo = PRIORITY_LABELS[item.priority] ?? PRIORITY_LABELS[8]!;
  const typeColor =
    item.type === "W6" ? "var(--validated-soft)" :
    item.type === "W1" && item.priority <= 4 ? "var(--primary-soft)" :
    item.type === "W3" || item.type === "W4" ? "var(--alternative-soft)" :
    "var(--card-2)";
  return `
<article class="work-card" style="border-left:3px solid ${priorityInfo.color}">
  <div class="work-card-head">
    <span class="work-priority" style="color:${priorityInfo.color}">${priorityInfo.label}</span>
    <span class="work-type">${item.type_label}</span>
  </div>
  <h4 class="work-title">${esc(item.description)}</h4>
  <div class="work-state">
    ${item.current_milestone ? `<span class="work-milestone">milestone: ${esc(item.current_milestone)}</span>` : ""}
    ${item.blocker_milestone ? `<span class="work-blocker">blocked at: ${esc(item.blocker_milestone)}</span>` : ""}
  </div>
  ${item.first_error ? `<p class="work-error">${esc(item.first_error)}</p>` : ""}
  <div class="work-actions">
    <div class="work-skill">
      <span class="work-label">Skill</span>
      <code>${esc(item.skill)}</code>
    </div>
    <div class="work-commands">
      <div class="work-cmd">
        <span class="work-label">Verify</span>
        <code>${esc(item.verify_command)}</code>
      </div>
      <div class="work-cmd">
        <span class="work-label">Report</span>
        <code>${esc(item.report_command)}</code>
      </div>
    </div>
  </div>
</article>`;
}

export function renderDashboard({
  fleetScan,
  workQueue,
}: {
  fleetScan: FleetScanResult;
  workQueue: WorkQueue;
}): string {
  const totalBooks = fleetScan.total_books;
  const totalItems = workQueue.total_items;
  const releaseEligible = fleetScan.milestone_counts["release-eligible"] ?? 0;
  const pacBooks = fleetScan.milestone_counts["private-authoring-complete"] ?? 0;
  const blocked = fleetScan.milestone_counts["null"] ?? fleetScan.milestone_counts["null" as string] ?? 0;
  const scanAge = new Date().getTime() - new Date(fleetScan.scanned_at).getTime();
  const scanAgeMin = Math.round(scanAge / 60000);

  const cards = workQueue.items.map(workCard).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>BookOps Dashboard — Work Queue</title>
<style>
@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500,600;700&family=JetBrains+Mono:wght@400;500;600&family=Manrope:wght@500;600;700;800&family=Newsreader:opsz,wght@6..72,300;6..72,400;6..72,500&display=swap");

:root {
  --paper:#f4efe6; --card:#fbf8f1; --card-2:#f6f1e7;
  --ink:#1c1813; --ink-2:#5f574a; --ink-3:#887d6e; --muted:#72695d;
  --hair:#ddd3c1; --hair-strong:#c8bca7;
  --primary:#1f6f6b; --primary-soft:#e1efeb;
  --secondary:#3b4b8a; --secondary-soft:#e5e8f4;
  --alternative:#a34a32; --alternative-soft:#f3e2d8;
  --shared:#654d9b; --shared-soft:#ebe5f4;
  --evidence:#9a6c16; --evidence-soft:#fff3d6;
  --critical:#b23a36; --critical-soft:#f7e3e2;
  --validated:#2f7d55; --validated-soft:#e6f0e6;
  --sans:"Inter",ui-sans-serif,system-ui,sans-serif;
  --display:"Manrope",ui-sans-serif,system-ui,sans-serif;
  --mono:"JetBrains Mono",ui-monospace,Menlo,monospace;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --paper:#17140f; --card:#211d16; --card-2:#1a1711;
    --ink:#f2ece0; --ink-2:#c3b8a5; --ink-3:#9b9081; --muted:#a3988a;
    --hair:#3a332a; --hair-strong:#524939;
    --primary:#6fc9c0; --primary-soft:#173330;
    --secondary:#93a4e8; --secondary-soft:#1c2140;
    --alternative:#e2937a; --alternative-soft:#3a231a;
    --shared:#b39ce4; --shared-soft:#2a2140;
    --evidence:#dcae52; --evidence-soft:#362a12;
    --critical:#e8837e; --critical-soft:#3a1e1d;
    --validated:#78c496; --validated-soft:#18301f;
  }
}

*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font-family:"Newsreader",Georgia,serif;font-size:17px;line-height:1.62;-webkit-font-smoothing:antialiased}
.wrap{width:min(100% - 40px,1220px);margin-inline:auto}
code{font-family:var(--mono);font-size:.82em;background:var(--card-2);border:1px solid var(--hair);border-radius:4px;padding:.06em .34em;white-space:nowrap;overflow-x:auto;display:inline-block;max-width:100%}

.mast{padding:48px 0 24px;border-bottom:1px solid var(--hair)}
.kicker{font-family:var(--sans);font-size:10.5px;letter-spacing:.17em;text-transform:uppercase;color:var(--muted);margin:0 0 12px}
h1{font-family:var(--display);font-size:clamp(26px,4vw,40px);font-weight:800;line-height:1.1;margin:0 0 10px;letter-spacing:-.015em}

.figures{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:24px 0 0}
.fig{background:var(--card);border:1px solid var(--hair);border-radius:8px;padding:14px 12px}
.fig-num{font-family:var(--display);font-size:28px;font-weight:800;line-height:1;margin:0 0 4px}
.fig-label{font-family:var(--sans);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}

.fleet{padding:32px 0;border-bottom:1px solid var(--hair)}
.fleet h2{font-family:var(--display);font-size:18px;font-weight:700;margin:0 0 16px}
.milestone-bar{display:flex;height:14px;border-radius:7px;overflow:hidden;border:1px solid var(--hair)}
.bar-seg{transition:width .3s}
.milestone-legend{display:flex;gap:14px;flex-wrap:wrap;margin-top:10px;font-family:var(--sans);font-size:11px;color:var(--ink-2)}
.legend-item{display:inline-flex;align-items:center;gap:4px}
.legend-item i{width:10px;height:10px;border-radius:2px;display:inline-block}

.queue{padding:32px 0 40px}
.queue h2{font-family:var(--display);font-size:18px;font-weight:700;margin:0 0 20px}
.queue-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:14px}
.work-card{background:var(--card);border:1px solid var(--hair);border-radius:8px;padding:16px;box-shadow:0 1px 0 rgba(28,24,19,.04)}
.work-card-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.work-priority{font-family:var(--sans);font-size:11px;font-weight:600;letter-spacing:.04em}
.work-type{font-family:var(--sans);font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);padding:2px 8px;border-radius:99px;background:var(--card-2)}
.work-title{font-family:var(--sans);font-size:14px;font-weight:600;margin:0 0 8px;line-height:1.35}
.work-state{display:flex;gap:12px;font-family:var(--sans);font-size:11px;color:var(--ink-2);margin-bottom:6px}
.work-milestone{color:var(--primary)}
.work-blocker{color:var(--critical)}
.work-error{font-family:var(--mono);font-size:11px;color:var(--critical);margin:0 0 10px;padding:6px 10px;background:var(--critical-soft);border-radius:4px;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.work-actions{border-top:1px solid var(--hair);padding-top:10px}
.work-label{font-family:var(--sans);font-size:9px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);display:block;margin-bottom:2px}
.work-skill{margin-bottom:8px}
.work-commands{display:grid;gap:6px}

footer{padding:24px 0 36px;border-top:1px solid var(--hair);font-family:var(--sans);font-size:11px;color:var(--muted)}
</style>
</head>
<body>

<header class="mast wrap">
  <p class="kicker">Infinity Notes · BookOps</p>
  <h1>Work Queue Dashboard</h1>
  <p style="color:var(--ink-2);max-width:66ch;margin:0;font-size:15px">
    Actionable tasks computed from live state. Each card names the skill to use,
    the workspace, the verify command, and the report command.
    Regenerate with <code>pnpm bookops dashboard</code>.
  </p>
  <div class="figures">
    <div class="fig"><p class="fig-num">${totalBooks}</p><p class="fig-label">Books Tracked</p></div>
    <div class="fig"><p class="fig-num" style="color:var(--validated)">${releaseEligible}</p><p class="fig-label">Release-Ready</p></div>
    <div class="fig"><p class="fig-num" style="color:var(--primary)">${pacBooks}</p><p class="fig-label">Near-Release</p></div>
    <div class="fig"><p class="fig-num" style="color:var(--critical)">${blocked}</p><p class="fig-label">Blocked</p></div>
    <div class="fig"><p class="fig-num">${totalItems}</p><p class="fig-label">Pending Tasks</p></div>
  </div>
</header>

<section class="fleet wrap">
  <h2>Fleet Milestone Distribution</h2>
  ${milestoneBar(fleetScan.milestone_counts)}
  <p style="font-family:var(--sans);font-size:11px;color:var(--muted);margin-top:8px">
    Scanned ${esc(fleetScan.scanned_at)} · ${fleetScan.scan_duration_ms}ms · cache age: ${scanAgeMin}min
  </p>
</section>

<section class="queue wrap">
  <h2>Work Queue (${totalItems} tasks)</h2>
  <div class="queue-grid">
${cards}
  </div>
</section>

<footer class="wrap">
  Generated from BookOps runtime state · Source of truth:
  <code>.infinity-notes/bookops/</code> · Regenerate:
  <code>pnpm bookops fleet scan --refresh && pnpm bookops dashboard</code>
</footer>
</body>
</html>`;
}

export function writeDashboard({
  html,
  outputPath,
}: {
  html: string;
  outputPath: string;
}): void {
  const directory = join(outputPath, "..");
  mkdirSync(directory, { recursive: true });
  writeFileSync(outputPath, html, { encoding: "utf8" });
}
