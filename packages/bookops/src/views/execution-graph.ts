import type {OperatorCapability} from "../cli/capabilities.ts";
import {createHash} from "node:crypto";

export interface ExecutionGraphInput {
  capabilities: readonly OperatorCapability[];
  generatedAt: string;
  sourceCommit: string;
  evidenceSha256: string;
  completedTasks: number[];
}

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const statusOrder = {operational: 0, "code-ready": 1, planned: 2, deferred: 3} as const;

function capabilityRows(capabilities: readonly OperatorCapability[]): string {
  return [...capabilities]
    .sort((left, right) => statusOrder[left.status] - statusOrder[right.status] || left.command.localeCompare(right.command))
    .map((capability) => `<tr>
      <th scope="row"><code>${esc(capability.command)}</code><span class="domain">${esc(capability.domain)}</span></th>
      <td>${esc(capability.summary)}</td>
      <td><span class="status status-${capability.status}">${esc(capability.status)}</span></td>
      <td class="proof" aria-label="implementation ${capability.implemented}, CLI ${capability.cli_exposed}, integration ${capability.integration_tested}, canary ${capability.live_canary}">
        <i class="${capability.implemented ? "yes" : "no"}">I</i><i class="${capability.cli_exposed ? "yes" : "no"}">C</i><i class="${capability.integration_tested ? "yes" : "no"}">T</i><i class="${capability.live_canary ? "yes" : "no"}">L</i>
      </td>
      <td>T${capability.target_task}</td>
    </tr>`).join("\n");
}

function flowLane({id, number, title, invariant, nodes}: {id: string; number: string; title: string; invariant: string; nodes: Array<[string, string, string]>}): string {
  return `<section class="flow-lane el f${id}" data-flow="${id}" aria-labelledby="flow-${id}">
    <header><span class="flow-number">${number}</span><div><h3 id="flow-${id}">${esc(title)}</h3><p>${esc(invariant)}</p></div></header>
    <div class="flow-track" tabindex="0" aria-label="${esc(title)} sequence; scroll horizontally when needed">
      ${nodes.map(([name, role, state], index) => `${index ? `<span class="edge" aria-hidden="true"><b>${number}.${index}</b></span>` : ""}<article class="node ${state}"><strong>${esc(name)}</strong><span>${esc(role)}</span><em>${esc(state.replace(/-/g, " "))}</em></article>`).join("")}
    </div>
  </section>`;
}

export function renderExecutionGraph(input: ExecutionGraphInput): string {
  const operational = input.capabilities.filter((item) => item.status === "operational").length;
  const codeReady = input.capabilities.filter((item) => item.status === "code-ready").length;
  const planned = input.capabilities.filter((item) => item.status === "planned").length;
  const taskProgress = `${input.completedTasks.length} / 16`;
  const byCommand = new Map(input.capabilities.map((capability) => [capability.command, capability.status]));
  const state = (command: string) => byCommand.get(command) ?? "planned";
  const completed = (task: number) => input.completedTasks.includes(task);
  const capabilitySha256 = createHash("sha256").update(JSON.stringify(input.capabilities)).digest("hex");
  const lanes = [
    flowLane({id: "authoring", number: "①", title: "Private authoring", invariant: "Assigned source bytes remain private; acceptance is human and hash-bound.", nodes: [
      ["Finalized source", "canonical workspace", "operational"], ["BookOps assignment", "scoped capability", state("bookops coordinator step")], ["Map → graph → sections", "editorial ledgers", state("bookops coordinator run")], ["Human acceptance", "review evidence", state("bookops review verify")], ["Private complete", "release boundary", "human-gated"],
    ]}),
    flowLane({id: "runtime", number: "②", title: "Runtime and recovery", invariant: "Plans are read-only; mutations are fenced; every attempt settles durably.", nodes: [
      ["Runtime guard", "Git + mode boundary", state("bookops runtime doctor")], ["Registry", "identity authority", state("bookops migrate apply")], ["Attempt + epoch", "fenced execution", state("bookops assignment settle")], ["Observation + blocker", "immutable evidence", state("bookops blocker list")], ["Checkpoint restore", "new epoch only", state("bookops checkpoint restore")],
    ]}),
    flowLane({id: "release", number: "③", title: "Immutable publication · Rollback recovery", invariant: "The Worker owns remote mutation; no second release starts before terminal closure.", nodes: [
      ["Read-only plan", "local + remote drift", state("release-ops plan")], ["Begin + apply", "plan-bound upload", state("release-ops begin")], ["Worker verification", "actual R2 bytes", state("release-ops verify-target")], ["Activate + verify", "Pages + live + chat", state("release-ops verify-live")], ["Live / rollback closure", "immutable terminal", state("release-ops close")],
    ]}),
    flowLane({id: "rollout", number: "④", title: "29-book rollout", invariant: "Infrastructure closes before cohort mutation; authoring fans out only after both canaries.", nodes: [
      ["Tasks 1–12", "factory remediation", completed(12) ? "operational" : "in-progress"],
      ["Register 29", "reviewed successor seed", completed(13) ? "operational" : "planned"],
      ["Private canary", "Communist Manifesto", completed(14) ? "operational" : completed(13) ? "in-progress" : "planned"],
      ["Release + rollback", "Why We Sleep", completed(15) ? "operational" : completed(13) ? "human-gated" : "planned"],
      ["28-book enrollment", "authorized 4+1 batch", completed(16) ? "operational" : "planned"],
    ]}),
  ].join("\n");

  return `<!doctype html>
<html lang="en" data-generated-at="${esc(input.generatedAt)}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BookOps Architecture &amp; Execution Atlas</title>
<style>
:root{--bg:#101715;--panel:#17201d;--panel2:#1d2925;--ink:#edf2e9;--muted:#9aaba3;--line:#344640;--mint:#82d2ad;--amber:#e4b65d;--blue:#8db9e8;--red:#e18474;--paper:#f1ede3;--black:#111714;--mono:"SFMono-Regular",Consolas,"Liberation Mono",monospace;--sans:Avenir,"Avenir Next",Segoe UI,sans-serif;--serif:Iowan Old Style,Palatino,Georgia,serif}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--sans);line-height:1.5}.skip{position:absolute;left:-9999px}.skip:focus{left:12px;top:12px;background:var(--panel);padding:10px;z-index:5}.shell{width:min(1480px,calc(100% - 36px));margin:auto}.mast{padding:56px 0 34px;border-bottom:1px solid var(--line);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:32px}.eyebrow,.section-label{font:700 11px/1 var(--mono);letter-spacing:.16em;text-transform:uppercase;color:var(--mint)}h1{font:500 clamp(38px,6vw,78px)/.98 var(--serif);letter-spacing:-.04em;margin:14px 0 18px;max-width:900px}.lede{font:400 17px/1.6 var(--serif);color:#c8d2cb;max-width:720px;margin:0}.stamp{align-self:end;border:1px solid var(--line);padding:16px 18px;min-width:250px;background:var(--panel);font:12px/1.7 var(--mono);color:var(--muted)}.stamp strong{display:block;color:var(--ink)}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:var(--line);border:1px solid var(--line);margin:28px 0}.metric{background:var(--panel);padding:20px}.metric strong{display:block;font:500 32px/1 var(--serif)}.metric span{font:10px/1 var(--mono);text-transform:uppercase;letter-spacing:.12em;color:var(--muted)}.architecture{padding:30px 0}.section-head{display:flex;justify-content:space-between;gap:20px;align-items:end;margin-bottom:18px}.section-head h2{font:500 30px/1.1 var(--serif);margin:6px 0 0}.flow-controls{display:flex;gap:8px;flex-wrap:wrap}.flow-controls button{border:1px solid var(--line);background:var(--panel);color:var(--ink);font:11px var(--mono);padding:9px 12px;cursor:pointer}.flow-controls button:hover,.flow-controls button[aria-pressed="true"]{border-color:var(--mint);color:var(--mint)}button:focus-visible,.flow-track:focus-visible{outline:3px solid var(--mint);outline-offset:2px}.atlas{border:1px solid var(--line);background:linear-gradient(120deg,#15201c,#101715 70%);padding:18px}.flow-lane{display:grid;grid-template-columns:260px minmax(760px,1fr);gap:20px;padding:18px 0;border-bottom:1px solid var(--line);transition:opacity .2s}.flow-lane:last-child{border:0}.flow-lane header{display:flex;gap:14px}.flow-number{font:24px var(--serif);color:var(--amber)}.flow-lane h3{margin:1px 0 5px;font:600 15px var(--sans)}.flow-lane p{margin:0;color:var(--muted);font:12px/1.5 var(--serif)}.flow-track{display:grid;grid-template-columns:repeat(9,max-content);align-items:center;overflow-x:auto;padding-bottom:5px}.node{width:150px;min-height:82px;padding:12px;border:1px solid var(--line);background:var(--panel2);display:flex;flex-direction:column}.node strong{font-size:12px}.node span{font:10px/1.35 var(--mono);color:var(--muted);margin-top:5px}.node em{font:700 9px var(--mono);letter-spacing:.09em;text-transform:uppercase;margin-top:auto;color:var(--amber)}.node.operational{border-color:var(--mint)}.node.operational em{color:var(--mint)}.node.code-ready{border-color:var(--blue)}.node.code-ready em{color:var(--blue)}.node.in-progress,.node.human-gated{border-color:var(--amber)}.edge{width:42px;height:1px;background:var(--amber);position:relative}.edge:after{content:"";position:absolute;right:0;top:-3px;border-left:6px solid var(--amber);border-top:3px solid transparent;border-bottom:3px solid transparent}.edge b{position:absolute;top:-17px;left:8px;font:8px var(--mono);color:var(--amber)}.atlas.is-authoring .el:not(.fauthoring),.atlas.is-runtime .el:not(.fruntime),.atlas.is-release .el:not(.frelease),.atlas.is-rollout .el:not(.frollout){opacity:.1}.flow-key{display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:var(--line);border:1px solid var(--line);margin-top:14px}.flow-key div{background:var(--panel);padding:12px;font:11px var(--mono);color:var(--muted)}.flow-key b{color:var(--amber)}.authority{padding:34px 0;display:grid;grid-template-columns:1fr 1.6fr;gap:22px}.authority-card,.capabilities{border:1px solid var(--line);background:var(--panel);padding:20px}.authority-card h2,.capabilities h2{font:500 27px var(--serif);margin:5px 0 18px}.authority-grid{display:grid;gap:1px;background:var(--line)}.authority-grid div{background:var(--panel2);padding:12px}.authority-grid strong{display:block;font-size:12px}.authority-grid span{font:11px var(--mono);color:var(--muted)}table{width:100%;border-collapse:collapse;font-size:12px}th{text-align:left;font:9px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted);padding:8px;border-bottom:1px solid var(--line)}td{padding:9px 8px;border-bottom:1px solid var(--line);vertical-align:top}th code,td code{font:10px var(--mono);text-transform:none;letter-spacing:0;color:var(--ink)}.domain{display:block;color:var(--muted);font:8px var(--mono);text-transform:uppercase;margin-top:3px}.status{font:700 8px var(--mono);text-transform:uppercase;padding:3px 5px;border:1px solid}.status-operational{color:var(--mint)}.status-code-ready{color:var(--blue)}.status-planned{color:var(--amber)}.status-deferred{color:var(--red)}.proof{white-space:nowrap}.proof i{display:inline-grid;place-items:center;width:18px;height:18px;border:1px solid var(--line);font:8px var(--mono);font-style:normal;margin-right:2px}.proof .yes{background:#264b3c;color:var(--mint)}.proof .no{color:#61716a}.foot{border-top:1px solid var(--line);padding:22px 0 40px;color:var(--muted);font:10px/1.6 var(--mono)}
@media(max-width:900px){.mast{grid-template-columns:1fr}.metrics{grid-template-columns:1fr 1fr}.flow-lane{grid-template-columns:1fr}.authority{grid-template-columns:1fr}.flow-key{grid-template-columns:1fr 1fr}.shell{width:min(100% - 24px,1480px)}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head><body><a class="skip" href="#main">Skip to architecture</a>
<header class="shell mast"><div><span class="eyebrow">Infinity Notes · I332 · Current evidence / Target architecture</span><h1>BookOps Architecture &amp; Execution Atlas</h1><p class="lede">One private control plane advances canonical book workspaces; one Worker-authoritative protocol closes publication. This view distinguishes code that exists from commands operators can actually run.</p></div><aside class="stamp"><span>Generation started</span><strong>${esc(input.generatedAt)}</strong><span>Evidence commit</span><strong>${esc(input.sourceCommit)}</strong><span>Evidence SHA-256</span><strong>${esc(input.evidenceSha256)}</strong><span>Scope</span><strong>Private authoring → immutable closure</strong></aside></header>
<main class="shell" id="main"><section class="metrics" aria-label="Readiness summary"><div class="metric"><strong>${taskProgress}</strong><span>I332 tasks complete</span></div><div class="metric"><strong>${operational}</strong><span>Operational commands</span></div><div class="metric"><strong>${codeReady}</strong><span>Code-ready commands</span></div><div class="metric"><strong>${planned}</strong><span>Planned commands</span></div></section>
<section class="architecture"><div class="section-head"><div><span class="section-label">01 · Layered flow map</span><h2>Four questions, four evidence-derived lanes</h2></div><div class="flow-controls" aria-label="Highlight a flow" aria-controls="atlas"><button type="button" data-flow="all" aria-pressed="true">All flows</button><button type="button" data-flow="authoring" aria-pressed="false">Private authoring</button><button type="button" data-flow="runtime" aria-pressed="false">Runtime recovery</button><button type="button" data-flow="release" aria-pressed="false">Publication</button><button type="button" data-flow="rollout" aria-pressed="false">29-book rollout</button></div></div><div class="atlas" id="atlas">${lanes}</div><div class="flow-key"><div><b>①</b> Canonical workspace → human acceptance</div><div><b>②</b> Guarded runtime → recoverable evidence</div><div><b>③</b> Reviewed plan → terminal closure</div><div><b>④</b> Remediation → canaries → cohort</div></div></section>
<section class="authority"><article class="authority-card"><span class="section-label">02 · Authority map</span><h2>One owner per decision</h2><div class="authority-grid"><div><strong>Canonical workspace</strong><span>source bytes, manifests, ledgers, notes</span></div><div><strong>Milestone oracle</strong><span>editorial predicates and first blocker</span></div><div><strong>BookOps runtime</strong><span>registry, attempts, leases, observations</span></div><div><strong>Notion + designated humans</strong><span>workflow and review authority</span></div><div><strong>ReleaseOps + Worker</strong><span>client transitions + remote mutation</span></div><div><strong>R2 + Pages</strong><span>immutable records + public realization</span></div></div></article><article class="capabilities"><span class="section-label">03 · Capability evidence</span><h2>Current command surface</h2><table><caption>Implementation, CLI, integration, and live-canary proof by command; catalog SHA-256 ${capabilitySha256}</caption><thead><tr><th scope="col">Command</th><th scope="col">Purpose</th><th scope="col">Status</th><th scope="col">I C T L</th><th scope="col">Task</th></tr></thead><tbody>${capabilityRows(input.capabilities)}</tbody></table></article></section></main>
<footer class="shell foot">Status rule: operational = CLI-exposed + integration-tested. I = implemented, C = CLI-exposed, T = integration-tested, L = live-canary. Planned target behavior is never presented as an executable command.</footer>
<script>(()=>{const atlas=document.getElementById("atlas");const buttons=[...document.querySelectorAll("[data-flow]")];for(const button of buttons){button.addEventListener("click",()=>{const flow=button.dataset.flow;atlas.className="atlas"+(flow==="all"?"":" is-"+flow);for(const item of buttons)item.setAttribute("aria-pressed",String(item===button));});}})();</script>
</body></html>`;
}
