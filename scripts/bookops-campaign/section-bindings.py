#!/usr/bin/env python3
"""Print the exact source-file set each Phase-4 section record must cite.

stageSectionsAuthored reconciles decoder section records against the ledgers by
SET EQUALITY, and the two rules are easy to get wrong by hand:

  thread record  (keyed by claim_id): the set of source.file across points[]
                 and concrete_anchors[] must equal the set of manifest paths of
                 that claim's evidence[] in claim-ledger.json
  concept record (keyed by concept_id): the set of source.file across
                 key_examples[] must equal the set of manifest paths of every
                 coverage unit that lists that concept

It also prints the name and decoder_role each thread record must carry, since
both are checked against thread-skeleton.json (depth 1 -> root, depth 2 ->
major, depth 3+ -> supporting or leaf).

Usage: python3 scripts/bookops-campaign/section-bindings.py <book-id>
"""
import json
import sys

book = sys.argv[1]
build = f"examples/{book}/book-build"
manifest = json.load(open(f"{build}/source-manifest.json"))
claims = json.load(open(f"{build}/claim-ledger.json"))
threads = json.load(open(f"{build}/thread-skeleton.json"))
coverage = json.load(open(f"{build}/coverage-ledger.json"))

path_by_id = {f["source_unit_id"]: f["path"] for f in manifest["files"]}
thread_by_claim = {t["claim_id"]: t for t in threads["threads"]}
name_by_thread_id = {t["thread_id"]: t["thread_name"] for t in threads["threads"]}

print("THREAD RECORDS")
for claim in claims["claims"]:
    if claim["disposition"] != "accepted":
        continue
    thread = thread_by_claim.get(claim["claim_id"])
    if thread is None:
        print(f"  {claim['claim_id']}: NO THREAD — the graph is inconsistent")
        continue
    depth = thread["depth"]
    role = "root" if depth == 1 else "major" if depth == 2 else "supporting | leaf"
    parent = name_by_thread_id.get(thread["parent_thread_id"]) if thread["parent_thread_id"] else None
    files = sorted({path_by_id[e["source_unit_id"]] for e in claim["evidence"]})
    print(f"  {claim['claim_id']}")
    print(f"    name          {thread['thread_name']}")
    print(f"    parent        {parent!r}")
    print(f"    decoder_role  {role}   (depth {depth})")
    print(f"    source.file set across points[] + concrete_anchors[] must equal:")
    for f in files:
        print(f"      {f}")

print("\nCONCEPT RECORDS")
sources = {}
for unit in coverage["units"]:
    path = path_by_id.get(unit["source_unit_id"])
    for name in unit.get("concepts", []):
        sources.setdefault(name, set()).add(path)
for name in sorted(sources):
    print(f"  {name}")
    print("    source.file set across key_examples[] must equal:")
    for f in sorted(sources[name]):
        print(f"      {f}")
