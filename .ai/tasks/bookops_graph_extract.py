#!/usr/bin/env python3
# ABOUTME: Extracts the BookOps operations plan into graph JSON for the execution board generator.
# ABOUTME: Reads .ai/tasks/bookops_operations_task_plan.md and writes /tmp/bookops_graph_data.json + /tmp/bookops_meta.json.
import json, re, io, sys

PLAN = io.open('.ai/tasks/bookops_operations_task_plan.md', encoding='utf-8').read()

# ---------------------------------------------------------------- helpers
def parse_deps(text):
    """Parse a Deps line into a list of task IDs."""
    m = re.search(r'\*\*Deps:?\*\*\s*(.+)', text)
    if not m:
        return []
    raw = m.group(1).strip()
    if raw.lower() in ('none', 'none (standalone)', ''):
        return []
    ids = []
    for token in re.findall(r'[A-G]\d+', raw):
        ids.append(token)
    return ids

def parse_status(text):
    m = re.search(r'\*\*Status:?\*\*\s*(.+?)(?:\n|$)', text)
    if not m:
        return 'unknown'
    s = m.group(1).strip().lower()
    if 'operational' in s and 'deferred' not in s:
        return 'operational'
    if 'deferred' in s:
        return 'deferred'
    if 'code-ready' in s or 'not yet' in s:
        return 'code-ready'
    return 'unknown'

def parse_exit(text):
    m = re.search(r'\*\*Exit evidence:?\*\*\s*(.+?)(?:\n\*\*|\n\n|\n##|$)', text, re.S)
    if not m:
        return 'none written'
    return m.group(1).strip().rstrip('.')

# ---------------------------------------------------------------- tasks
tasks = []
live = []
sections = re.split(r'\n### Task ', PLAN)
for i, sec in enumerate(sections):
    if i == 0:
        continue
    lines = sec.strip().split('\n')
    heading = lines[0].strip()
    id_match = re.match(r'([A-G]\d+)', heading)
    task_id = id_match.group(1) if id_match else heading
    # capture the full block until the next task or phase heading
    body = '\n'.join(lines)
    # extract task text (first sentence after the heading)
    text_m = re.search(r'^(?:[^\n]*\n)?(.+?)(?:\n\n|\n\*\*)', body, re.M)
    text = heading.split(':', 1)[-1].strip() if ':' in heading else heading
    deps = parse_deps(body)
    status = parse_status(body)
    exit_ev = parse_exit(body)
    phase = task_id[0]  # A, B, C, etc.

    task = {
        'id': task_id,
        'text': text,
        'phase': phase,
        'deps': deps,
        'status': status,
        'exit': exit_ev,
        'struck': False,
    }
    tasks.append(task)
    live.append(task)

# ---------------------------------------------------------------- graph computation
TASK_IDS = [t['id'] for t in tasks]
TASK_SET = set(TASK_IDS)
DEPS = {t['id']: [d for d in t['deps'] if d in TASK_SET] for t in tasks}
CHILDREN = {tid: [] for tid in TASK_IDS}
for tid, deps in DEPS.items():
    for d in deps:
        if d in CHILDREN:
            CHILDREN[d].append(tid)

# longest-path depth (topological)
def topo_sort():
    in_deg = {tid: len(DEPS[tid]) for tid in TASK_IDS}
    queue = [tid for tid in TASK_IDS if in_deg[tid] == 0]
    result = []
    while queue:
        node = queue.pop(0)
        result.append(node)
        for child in CHILDREN[node]:
            in_deg[child] -= 1
            if in_deg[child] == 0:
                queue.append(child)
    if len(result) != len(TASK_IDS):
        raise SystemExit('CYCLE DETECTED in dependency graph')
    return result

TOPO = topo_sort()
DEPTH = {}
for tid in TOPO:
    if not DEPS[tid]:
        DEPTH[tid] = 0
    else:
        DEPTH[tid] = 1 + max(DEPTH[d] for d in DEPS[tid])

# transitive reach (descendants)
REACH = {tid: set() for tid in TASK_IDS}
for tid in reversed(TOPO):
    for child in CHILDREN[tid]:
        REACH[tid].add(child)
        REACH[tid] |= REACH[child]

# longest chain
def find_longest():
    best = []
    def dfs(node, path):
        nonlocal best
        path.append(node)
        if not CHILDREN[node]:
            if len(path) > len(best):
                best = list(path)
        else:
            for child in CHILDREN[node]:
                dfs(child, path)
        path.pop()
    for tid in TASK_IDS:
        if not DEPS[tid]:
            dfs(tid, [])
    return best

LONGEST = find_longest()

# startable (no unfinished deps)
def is_done(tid):
    t = next(t for t in tasks if t['id'] == tid)
    return t['status'] == 'operational'

STARTABLE = [tid for tid in TASK_IDS if not any(d for d in DEPS[tid])]

# isolated (no deps and no children)
ISOLATED = [tid for tid in TASK_IDS if not DEPS[tid] and not CHILDREN[tid]]

# done set
DONE = {t['id'] for t in tasks if t['status'] == 'operational'}
DEFERRED = {t['id'] for t in tasks if t['status'] == 'deferred'}
CODE_READY = {t['id'] for t in tasks if t['status'] == 'code-ready'}

# ---------------------------------------------------------------- phases
PHASE_META = {}
phase_section = re.search(r'## Phase Overview\n(.+?)(?:\n##|\Z)', PLAN, re.S)
if phase_section:
    for line in phase_section.group(1).split('\n'):
        line = line.strip()
        if not line.startswith('|') or line.startswith('|---'):
            continue
        cells = [c.strip() for c in line.split('|')]
        # cells[0] is empty (leading |), cells[1] is the phase letter
        if len(cells) >= 4 and cells[1] in 'ABCDEFG':
            PHASE_META[cells[1]] = {'name': cells[2], 'count': cells[3], 'status': cells[4] if len(cells) > 4 else ''}

# ---------------------------------------------------------------- emit
graph_data = {
    'tasks': tasks,
    'live': live,
    'longest': LONGEST,
    'startable': STARTABLE,
    'isolated': ISOLATED,
    'done': sorted(DONE),
    'deferred': sorted(DEFERRED),
    'code_ready': sorted(CODE_READY),
    'depth': DEPTH,
    'reach': {k: sorted(v) for k, v in REACH.items()},
    'children': {k: sorted(v) for k, v in CHILDREN.items()},
}

meta = {
    'phases': {k: v['name'] for k, v in PHASE_META.items()},
    'phase_status': {k: v.get('status', '') for k, v in PHASE_META.items()},
    'total_tasks': len(tasks),
    'operational': len(DONE),
    'deferred': len(DEFERRED),
    'code_ready': len(CODE_READY),
    'title': 'Infinity Notes BookOps Operations',
    'subtitle': 'Post-migration operational procedures and deployment workflow',
}

with io.open('/tmp/bookops_graph_data.json', 'w', encoding='utf-8') as f:
    json.dump(graph_data, f, indent=2)
with io.open('/tmp/bookops_meta.json', 'w', encoding='utf-8') as f:
    json.dump(meta, f, indent=2)

print(f"Extracted {len(tasks)} tasks across {len(PHASE_META)} phases")
print(f"  operational: {len(DONE)}, code-ready: {len(CODE_READY)}, deferred: {len(DEFERRED)}")
print(f"  longest chain: {' → '.join(LONGEST)} ({len(LONGEST)} nodes)")
print(f"  startable: {STARTABLE}")
print(f"  isolated: {ISOLATED}")
