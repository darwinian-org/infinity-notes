#!/usr/bin/env python3
"""Rename thread/concept names that the renderer will reject, across every
artifact that carries them, so the identity stays consistent.

A record's name is its note filename and slug, so a name containing
< > " | ? # * : \\ / cannot render (see render_safe_names.py). Because
stageSectionsAuthored matches section records to the coverage ledger by exact
string equality, the name has to change in EVERY artifact at once or the
bindings break. This does that in one pass:

    coverage-ledger.json    units[].concepts[], units[].note_coverage[]
    concept-inventory.json  concepts[].name
    claim-ledger.json       claims[].concepts[]
    thread-skeleton.json    threads[].thread_name, threads[].parent_thread_id is an
                            id, not a name, so it is left alone
    sections/*.json         concepts[].name, threads[].name, threads[].parent,
                            and [[wiki links]] anywhere in the file
    book-config.json        root_thread, welcome summary prose, reading-path
                            items - Welcome.md renders from these and its wiki
                            links must resolve against the note tree

New names come from clean_name, which mirrors the platform's own
prepare-config.mjs sanitisation (":" -> " -", "/" -> " and ").

AFTER RUNNING THIS the gates must be re-signed, because the signed artifacts
changed. For a book at gap-accepted:  gap-gate.py <book> <packet>
For a book at graph-approved or later: gap-gate.py then gate-apply.py.
Then re-run the audits, and re-render if the book had already rendered.

Usage:
  python3 scripts/bookops-campaign/repair-unsafe-names.py <book-id> [--apply]
  python3 scripts/bookops-campaign/repair-unsafe-names.py <book-id> --rename "OLD=NEW" [--apply]

Without --apply it only reports what it would change. --rename applies an
explicit rename instead of the render-safety sweep, for a name that renders fine
but is wrong - a title promising content its note does not deliver, say.
"""
import glob
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_safe_names import clean_name, is_render_safe


def collect(book):
    build = f"examples/{book}/book-build"
    names = set()
    coverage = f"{build}/coverage-ledger.json"
    if os.path.exists(coverage):
        for unit in json.load(open(coverage)).get("units", []):
            names.update(n for n in unit.get("concepts", []) if n)
    inventory = f"{build}/concept-inventory.json"
    if os.path.exists(inventory):
        names.update(c["name"] for c in json.load(open(inventory)).get("concepts", []))
    threads = f"{build}/thread-skeleton.json"
    if os.path.exists(threads):
        names.update(t["thread_name"] for t in json.load(open(threads)).get("threads", []))
    return {n: clean_name(n) for n in sorted(names) if not is_render_safe(n)}


def rewrite_json(path, rename, transform):
    if not os.path.exists(path):
        return 0
    data = json.load(open(path))
    count = transform(data, rename)
    if count:
        json.dump(data, open(path, "w"), indent=2, ensure_ascii=False)
    return count


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    book = sys.argv[1]
    apply_changes = "--apply" in sys.argv
    build = f"examples/{book}/book-build"

    rename = {}
    if "--rename" in sys.argv:
        spec = sys.argv[sys.argv.index("--rename") + 1]
        old, _, new = spec.partition("=")
        if not old or not new:
            print('--rename takes "OLD=NEW"')
            return 2
        rename = {old: new}
    else:
        rename = collect(book)
    if not rename:
        print(f"{book}: every name is render-safe")
        return 0
    for new in rename.values():
        if not is_render_safe(new):
            print(f"REFUSING: the replacement name is not render-safe: {new}")
            return 1

    print(f"{book}: {len(rename)} name(s) to repair")
    for old, new in rename.items():
        print(f"    {old}")
        print(f"      -> {new}")
    if not apply_changes:
        print("\n(dry run - pass --apply to write)")
        return 0

    touched = {}

    def coverage(data, ren):
        n = 0
        for unit in data.get("units", []):
            new_concepts = []
            for name in unit.get("concepts", []):
                if name in ren:
                    n += 1
                    new_concepts.append(ren[name])
                else:
                    new_concepts.append(name)
            unit["concepts"] = new_concepts
            paths = []
            for path in unit.get("note_coverage", []):
                for old, new in ren.items():
                    if old in path:
                        path = path.replace(old, new)
                        n += 1
                paths.append(path)
            unit["note_coverage"] = paths
        return n

    def inventory(data, ren):
        n = 0
        for concept in data.get("concepts", []):
            if concept["name"] in ren:
                concept["name"] = ren[concept["name"]]
                n += 1
        return n

    def claims(data, ren):
        n = 0
        for claim in data.get("claims", []):
            new = []
            for name in claim.get("concepts", []):
                if name in ren:
                    n += 1
                    new.append(ren[name])
                else:
                    new.append(name)
            claim["concepts"] = new
        return n

    def threads(data, ren):
        n = 0
        for thread in data.get("threads", []):
            if thread.get("thread_name") in ren:
                thread["thread_name"] = ren[thread["thread_name"]]
                n += 1
        return n

    touched["coverage-ledger.json"] = rewrite_json(f"{build}/coverage-ledger.json", rename, coverage)
    touched["concept-inventory.json"] = rewrite_json(f"{build}/concept-inventory.json", rename, inventory)
    touched["claim-ledger.json"] = rewrite_json(f"{build}/claim-ledger.json", rename, claims)
    touched["thread-skeleton.json"] = rewrite_json(f"{build}/thread-skeleton.json", rename, threads)

    # book-config.json carries thread names too - root_thread, the welcome
    # summary prose, and reading_path items - and the renderer resolves its
    # wiki links against the note tree. Missing it leaves Welcome.md pointing
    # at a note that no longer exists, which fails the render outright.
    config_path = f"{build}/book-config.json"
    if os.path.exists(config_path):
        text = original = open(config_path, encoding="utf-8").read()
        for old_name, new_name in rename.items():
            text = text.replace(old_name, new_name)
        if text != original:
            json.loads(text)
            open(config_path, "w", encoding="utf-8").write(text)
            touched["book-config.json"] = "rewritten"

    # Section records carry the names as identity AND inside [[wiki links]] and
    # prose, so a plain text substitution is the reliable pass here. But that
    # cuts both ways: repointing a link mechanically leaves the SURROUNDING
    # PROSE describing the old identity, and link-check still passes because the
    # target resolves. On leviathan this left a thread quoting Josiah/canon
    # material attributed to a concept that, after the rename, was entirely
    # about excommunication. So record every prose occurrence for review.
    prose_hits = []
    for path in sorted(glob.glob(f"{build}/sections/*.json")):
        text = original = open(path, encoding="utf-8").read()
        for old, new in rename.items():
            text = text.replace(json.dumps(old, ensure_ascii=False)[1:-1],
                                json.dumps(new, ensure_ascii=False)[1:-1])
            text = text.replace(old, new)
        for old in rename:
            for line in original.splitlines():
                if old in line and f'"name": "{old}"' not in line and f'"neighbor": "{old}"' not in line:
                    prose_hits.append((os.path.relpath(path, build), old, line.strip()[:160]))
        if text != original:
            json.loads(text)  # refuse to write anything that is no longer valid JSON
            open(path, "w", encoding="utf-8").write(text)
            touched[os.path.relpath(path, build)] = "rewritten"

    for name, count in touched.items():
        if count:
            print(f"    {name}: {count}")
    if prose_hits:
        print(f"\nREVIEW THESE {len(prose_hits)} PROSE OCCURRENCE(S) BY HAND.")
        print("The substitution repointed them, but prose around a renamed link still")
        print("describes the OLD identity, and link-check will not catch it:")
        for where, old, line in prose_hits[:25]:
            print(f"    {where}: {line}")
        if len(prose_hits) > 25:
            print(f"    ... and {len(prose_hits) - 25} more")

    print("\nNow re-sign the gates (the signed artifacts changed):")
    print(f"    python3 scripts/bookops-campaign/gap-gate.py {book} <packet>")
    print(f"    python3 scripts/bookops-campaign/gate-apply.py {book} <packet>   # if at graph-approved+")
    print(f"    python3 scripts/bookops-campaign/audit-graph-invariants.py {book}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
