#!/usr/bin/env python3
# ABOUTME: Generates the BookOps operations execution-graph HTML from extracted plan data.
# ABOUTME: Reads /tmp/bookops_graph_data.json + /tmp/bookops_meta.json; emits the board with house CSS.
import json, io, re, html, os
import collections

G = json.load(io.open(os.environ.get('BOOKOPS_GRAPH_DATA', '/tmp/bookops_graph_data.json')))
M = json.load(io.open(os.environ.get('BOOKOPS_GRAPH_META', '/tmp/bookops_meta.json')))
LIVE = {t['id']: t for t in G['live']}
ALL = {t['id']: t for t in G['tasks']}
ORDER = [t['id'] for t in G['tasks']]
LONGEST = G['longest']
DONE = set(G.get('done', []))
DEFERRED = set(G.get('deferred', []))
CODE_READY = set(G.get('code_ready', []))
STARTABLE = set(G.get('startable', []))
ISOLATED = set(G.get('isolated', []))
DEPTH = G['depth']
CHILDREN = G['children']
PHASES = M['phases']

PHASE_META = {
    'A': ('Pre-Deployment Gates', 'a'), 'B': ('Deployment', 'b'),
    'C': ('Post-Deployment', 'c'), 'D': ('Fleet Audit', 'd'),
    'E': ('Book Authoring', 'e'), 'F': ('Migration & Onboarding', 'f'),
    'G': ('Skill & Card Mgmt', 'g'),
}

def primary(tid):
    return ALL[tid]['phase']

def status_label(tid):
    if tid in DONE: return 'operational', 'validated'
    if tid in CODE_READY: return 'code-ready', 'evidence'
    if tid in DEFERRED: return 'deferred', 'critical'
    return 'unknown', 'critical'

def md(s):
    s = html.escape(s)
    s = re.sub(r'`([^`]+)`', r'<code>\1</code>', s)
    s = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', s)
    return s

# ---------------------------------------------------------------- compute figures
TOTAL = len(ALL)
N_DONE = len(DONE)
N_READY = len(CODE_READY)
N_DEFERRED = len(DEFERRED)
N_CHAIN = len(LONGEST)
N_STARTABLE = len(STARTABLE)
N_ISOLATED = len(ISOLATED)
CHAIN_START = LONGEST[0]
CHAIN_END = LONGEST[-1]

# depth histogram
HIST = collections.Counter(DEPTH.values())
MAX_DEPTH = max(DEPTH.values()) if DEPTH else 0

# per-phase counts
PHASE_COUNTS = collections.Counter(primary(tid) for tid in ALL)

# status label mapping for CSS
STATUS_COLORS = {
    'operational': ('var(--validated)', 'var(--validated-soft)'),
    'code-ready': ('var(--evidence)', 'var(--evidence-soft)'),
    'deferred': ('var(--critical)', 'var(--critical-soft)'),
    'unknown': ('var(--ink-3)', 'var(--card-2)'),
}

# ---------------------------------------------------------------- SVG graph
def build_svg():
    COL_W = 140
    NODE_W = 100
    NODE_H = 30
    ROW_G = 16
    PAD = 30

    # group by depth
    by_depth = collections.defaultdict(list)
    for tid in ORDER:
        by_depth[DEPTH[tid]].append(tid)

    max_col = max(len(v) for v in by_depth.values()) if by_depth else 1
    svg_w = PAD * 2 + (MAX_DEPTH + 1) * COL_W
    svg_h = PAD * 2 + max_col * (NODE_H + ROW_G)

    pos = {}
    for d in range(MAX_DEPTH + 1):
        nodes = by_depth.get(d, [])
        for i, tid in enumerate(nodes):
            x = PAD + d * COL_W
            y = PAD + i * (NODE_H + ROW_G)
            pos[tid] = (x, y)

    parts = [f'<svg viewBox="0 0 {svg_w} {svg_h}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;font-family:var(--mono);">']

    # edges
    for tid in ORDER:
        for child in CHILDREN[tid]:
            if tid in pos and child in pos:
                x1, y1 = pos[tid]
                x2, y2 = pos[child]
                x1e, y1e = x1 + NODE_W, y1 + NODE_H // 2
                x2s, y2s = x2, y2 + NODE_H // 2
                on_chain = tid in LONGEST and child in LONGEST
                color = 'var(--critical)' if on_chain else 'var(--hair-strong)'
                width = '2.5' if on_chain else '1'
                mid_x = (x1e + x2s) // 2
                parts.append(
                    f'<path d="M{x1e},{y1e} C{mid_x},{y1e} {mid_x},{y2s} {x2s},{y2s}" '
                    f'fill="none" stroke="{color}" stroke-width="{width}" opacity="{0.85 if on_chain else 0.5}"/>'
                )

    # nodes
    for tid in ORDER:
        if tid not in pos:
            continue
        x, y = pos[tid]
        st, _ = status_label(tid)
        fill = STATUS_COLORS[st][1]
        stroke = STATUS_COLORS[st][0]
        on_chain = tid in LONGEST
        parts.append(
            f'<g class="ops-node" data-id="{tid}">'
            f'<rect x="{x}" y="{y}" width="{NODE_W}" height="{NODE_H}" rx="5" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="{2 if on_chain else 1}"/>'
            f'<text x="{x + NODE_W // 2}" y="{y + NODE_H // 2 + 4}" text-anchor="middle" '
            f'font-size="10" fill="var(--ink)">{tid}</text></g>'
        )

    parts.append('</svg>')
    return ''.join(parts)

SVG = build_svg()

# ---------------------------------------------------------------- task cards
def build_cards():
    cards = []
    for phase_id in sorted(PHASE_META.keys()):
        phase_name = PHASE_META[phase_id][0]
        phase_tasks = [tid for tid in ORDER if primary(tid) == phase_id]
        if not phase_tasks:
            continue
        hue = PHASE_META[phase_id][1]
        items = []
        for tid in phase_tasks:
            t = ALL[tid]
            st, css_cls = status_label(tid)
            deps_str = ', '.join(t['deps']) if t['deps'] else '—'
            items.append(f'''<article class="ops-card" data-id="{tid}">
<div class="ops-card-head"><span class="ops-id">{tid}</span>
<span class="ops-status ops-status--{css_cls}">{st}</span></div>
<p class="ops-text">{md(t['text'])}</p>
<dl class="ops-meta">
<dt>Deps</dt><dd>{deps_str}</dd>
<dt>Exit</dt><dd>{md(t['exit'])}</dd>
</dl>
</article>''')
        cards.append(f'''<section class="ops-phase" id="phase-{hue}">
<h3 class="ops-phase-title">{phase_id} — {phase_name}</h3>
<div class="ops-grid">{''.join(items)}</div>
</section>''')
    return '\n'.join(cards)

CARDS = build_cards()

# ---------------------------------------------------------------- HTML template
DOC = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>{M['title']} — Execution Graph</title>
<style>
@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500,600;700&family=JetBrains+Mono:wght@400;500;600&family=Manrope:wght@500;600;700;800&family=Newsreader:opsz,wght@6..72,300;6..72,400;6..72,500;6..72,600&display=swap");

:root {{
  --paper:#f4efe6; --paper-deep:#ebe2d4; --card:#fbf8f1; --card-2:#f6f1e7;
  --ink:#1c1813; --ink-2:#5f574a; --ink-3:#887d6e; --muted-text:#72695d;
  --hair:#ddd3c1; --hair-strong:#c8bca7;
  --primary:#1f6f6b; --primary-soft:#e1efeb;
  --secondary:#3b4b8a; --secondary-soft:#e5e8f4;
  --evidence:#9a6c16; --evidence-soft:#fff3d6;
  --critical:#b23a36; --critical-soft:#f7e3e2;
  --validated:#2f7d55; --validated-soft:#e6f0e6;
  --shadow:0 1px 0 rgba(28,24,19,.04), 0 18px 35px -30px rgba(28,24,19,.65);
  --page:1220px;
  --sans:"Inter",ui-sans-serif,system-ui,sans-serif;
  --display:"Manrope",ui-sans-serif,system-ui,sans-serif;
  --body:"Newsreader",Georgia,serif;
  --mono:"JetBrains Mono",ui-monospace,Menlo,monospace;
}}
:root:not([data-theme="light"]) {{ color-scheme:light; }}
@media (prefers-color-scheme: dark) {{
  :root:not([data-theme="light"]) {{
    --paper:#17140f; --paper-deep:#100e0a; --card:#211d16; --card-2:#1a1711;
    --ink:#f2ece0; --ink-2:#c3b8a5; --ink-3:#9b9081; --muted-text:#a3988a;
    --hair:#3a332a; --hair-strong:#524939;
    --primary:#6fc9c0; --primary-soft:#173330;
    --secondary:#93a4e8; --secondary-soft:#1c2140;
    --evidence:#dcae52; --evidence-soft:#362a12;
    --critical:#e8837e; --critical-soft:#3a1e1d;
    --validated:#78c496; --validated-soft:#18301f;
    --shadow:0 1px 0 rgba(0,0,0,.3), 0 18px 35px -30px rgba(0,0,0,.9);
    color-scheme:dark;
  }}
}}

*{{box-sizing:border-box}}
body{{margin:0;background:var(--paper);color:var(--ink);font-family:var(--body);font-size:17px;line-height:1.62;-webkit-font-smoothing:antialiased;overflow-x:hidden}}
.wrap{{width:min(100% - 40px,var(--page));margin-inline:auto}}
.mono{{font-family:var(--mono);font-size:.82em}}

/* masthead */
.mast{{padding:54px 0 28px;border-bottom:1px solid var(--hair)}}
.kicker{{font-family:var(--sans);font-size:10.5px;letter-spacing:.17em;text-transform:uppercase;color:var(--muted-text);margin:0 0 16px}}
h1{{font-family:var(--display);font-size:clamp(30px,4.5vw,46px);font-weight:800;line-height:1.08;margin:0 0 14px;letter-spacing:-.015em}}
.standfirst{{font-size:18px;line-height:1.58;color:var(--ink-2);max-width:66ch;margin:0}}

/* figures strip */
.figures{{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin:32px 0 0}}
.fig{{background:var(--card);border:1px solid var(--hair);border-radius:8px;padding:16px 14px;box-shadow:var(--shadow)}}
.fig-num{{font-family:var(--display);font-size:26px;font-weight:800;line-height:1;margin:0 0 4px}}
.fig-label{{font-family:var(--sans);font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted-text)}}

/* graph */
.graph-section{{padding:36px 0;border-bottom:1px solid var(--hair)}}
.graph-section h2{{font-family:var(--display);font-size:22px;font-weight:700;margin:0 0 18px}}
.graph-box{{background:var(--card);border:1px solid var(--hair);border-radius:10px;padding:22px;box-shadow:var(--shadow);overflow-x:auto}}
.legend{{display:flex;gap:16px;flex-wrap:wrap;margin-top:14px;font-family:var(--sans);font-size:11.5px;color:var(--ink-2)}}
.legend span{{display:inline-flex;align-items:center;gap:5px}}
.legend i{{width:12px;height:12px;border-radius:3px;display:inline-block}}

/* cards */
.cards-section{{padding:36px 0 50px}}
.cards-section h2{{font-family:var(--display);font-size:22px;font-weight:700;margin:0 0 24px}}
.ops-phase{{margin-bottom:34px}}
.ops-phase-title{{font-family:var(--display);font-size:16px;font-weight:700;margin:0 0 14px;padding-bottom:8px;border-bottom:2px solid var(--hair)}}
.ops-grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:14px}}
.ops-card{{background:var(--card);border:1px solid var(--hair);border-radius:8px;padding:16px;box-shadow:var(--shadow)}}
.ops-card-head{{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}}
.ops-id{{font-family:var(--mono);font-size:13px;font-weight:600;color:var(--secondary)}}
.ops-status{{font-family:var(--sans);font-size:10px;letter-spacing:.06em;text-transform:uppercase;padding:2px 8px;border-radius:99px}}
.ops-status--validated{{background:var(--validated-soft);color:var(--validated)}}
.ops-status--evidence{{background:var(--evidence-soft);color:var(--evidence)}}
.ops-status--critical{{background:var(--critical-soft);color:var(--critical)}}
.ops-text{{font-size:14px;line-height:1.48;margin:0 0 10px;color:var(--ink-2)}}
.ops-meta{{margin:0;font-size:12px;line-height:1.5}}
.ops-meta dt{{font-family:var(--sans);font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted-text);margin-top:6px}}
.ops-meta dd{{margin:0;color:var(--ink-2)}}
code{{font-family:var(--mono);font-size:.84em;background:var(--card-2);border:1px solid var(--hair);border-radius:4px;padding:.06em .34em}}

/* chain highlight */
.chain-note{{font-family:var(--sans);font-size:13px;color:var(--ink-2);margin:14px 0 0;padding:10px 14px;background:var(--card-2);border-left:3px solid var(--critical);border-radius:0 6px 6px 0}}

footer{{padding:30px 0 40px;border-top:1px solid var(--hair);font-family:var(--sans);font-size:12px;color:var(--muted-text)}}
</style>
</head>
<body>

<header class="mast wrap">
  <p class="kicker">Infinity Notes · BookOps Operations</p>
  <h1>Execution Graph</h1>
  <p class="standfirst">The operational procedures for the Infinity Notes book platform
  after the CL-2 1 migration — __TOTAL__ tasks across __N_PHASES__ phases covering
  pre-deployment gates, the immutable release protocol, fleet audits, agent
  authoring, migration onboarding, and skill management.</p>
  <div class="figures">
    <div class="fig"><p class="fig-num" style="color:var(--validated)">__N_DONE__</p><p class="fig-label">Operational</p></div>
    <div class="fig"><p class="fig-num" style="color:var(--evidence)">__N_READY__</p><p class="fig-label">Code-Ready</p></div>
    <div class="fig"><p class="fig-num" style="color:var(--critical)">__N_DEFERRED__</p><p class="fig-label">Deferred</p></div>
    <div class="fig"><p class="fig-num">__N_CHAIN__</p><p class="fig-label">Longest Chain</p></div>
    <div class="fig"><p class="fig-num">__N_STARTABLE__</p><p class="fig-label">Startable</p></div>
  </div>
</header>

<section class="graph-section wrap">
  <h2>Dependency Graph</h2>
  <div class="graph-box">
    __SVG__
    <div class="legend">
      <span><i style="background:var(--validated-soft);border:1px solid var(--validated)"></i>Operational</span>
      <span><i style="background:var(--evidence-soft);border:1px solid var(--evidence)"></i>Code-Ready</span>
      <span><i style="background:var(--critical-soft);border:1px solid var(--critical)"></i>Deferred</span>
      <span><i style="background:transparent;border:2px solid var(--critical)"></i>On Longest Chain</span>
    </div>
  </div>
  <p class="chain-note">The longest chain runs <strong>__CHAIN_START__ → … → __CHAIN_END__</strong>
  through __N_CHAIN__ nodes: the full deployment pipeline from milestone
  derivation through release closure and incident handling.</p>
</section>

<section class="cards-section wrap">
  <h2>Task Detail by Phase</h2>
  __CARDS__
</section>

<footer class="wrap">
  Generated from <code>.ai/tasks/bookops_operations_task_plan.md</code> by
  <code>bookops_execution_graph_build.py</code> · Regenerate with
  <code>python3 .ai/tasks/bookops_graph_extract.py && python3 .ai/tasks/bookops_execution_graph_build.py</code>
</footer>
</body>
</html>'''

# ---------------------------------------------------------------- substitute
substitutions = {
    '__TOTAL__': str(TOTAL),
    '__N_PHASES__': str(len(PHASE_META)),
    '__N_DONE__': str(N_DONE),
    '__N_READY__': str(N_READY),
    '__N_DEFERRED__': str(N_DEFERRED),
    '__N_CHAIN__': str(N_CHAIN),
    '__N_STARTABLE__': str(N_STARTABLE),
    '__CHAIN_START__': CHAIN_START,
    '__CHAIN_END__': CHAIN_END,
    '__SVG__': SVG,
    '__CARDS__': CARDS,
}

for token, value in substitutions.items():
    DOC = DOC.replace(token, value)

out_path = '.ai/tasks/bookops_operations_execution_graph.html'
with io.open(out_path, 'w', encoding='utf-8') as f:
    f.write(DOC)
print(f"Wrote {out_path} ({len(DOC)} bytes)")

# Verify no unreplaced placeholders
remaining = re.findall(r'__[A-Z0-9]+__', DOC)
if remaining:
    print(f"WARNING: unreplaced placeholders: {remaining}")
    sys.exit(1)
else:
    print("✓ No unreplaced placeholders")
