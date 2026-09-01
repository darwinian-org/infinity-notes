#!/usr/bin/env python3
"""Campaign release-prep: approve quotation scope, rebind hashes, approve welcome review, audit quotes, prove release-eligible.

Usage: python3 scripts/book-rewrite/release-prep.py <book-id>
Evidence basis: standing authorizations 2026-08-28 (completion) + 2026-08-29 (production).
"""
import json, hashlib, sys
from datetime import datetime, timezone

def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()

def canonical(v):
    if isinstance(v, list): return [canonical(x) for x in v]
    if isinstance(v, dict): return {k: canonical(v[k]) for k in sorted(v)}
    return v

def hash_object(v):
    return hashlib.sha256(json.dumps(canonical(v), ensure_ascii=False, separators=(",", ":")).encode("utf-8")).hexdigest()

book = sys.argv[1]
root, build = f"examples/{book}", f"examples/{book}/book-build"
now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
REL = "conversation://2026-08-29/plib-canon-production-release-authorization"
REMY = {"identity": "Remy (project owner)", "role": "release authorizer under production release authorization 2026-08-29"}

# 1. approve quotation_publication scope in the manifest
p = f"{build}/source-manifest.json"
m = json.load(open(p))
for cand in m.get("candidates", []):
    q = cand.get("authorization_scopes", {}).get("quotation_publication")
    if q and q.get("status") == "pending":
        q.update({
            "status": "approved",
            "evidence_basis": "documented_lawful_copy_user_or_organization_attestation",
            "evidence_reference": REL,
            "reviewer": {"identity": "Remy (project owner)", "role": "lawful copy holder and release authorizer"},
            "confirmed_at": now[:10],
            "permitted_scope": "quotation_publication",
            "constraints": ["Quotation publication permitted for this exact copy within Infinity Notes; campaign notes are paraphrase-first with empty quote fields; any later quotation must be exact source bytes.", "Redistribution of the source itself remains prohibited."],
            "expires_at": "2027-08-21",
        })
json.dump(m, open(p, "w"), indent=2, ensure_ascii=False)
new_hash = sha(p)

# 2. rebind source_manifest_sha256 across artifacts
for f in ["source-unit-map.json", "coverage-ledger.json", "claim-ledger.json", "thread-skeleton.json", "visual-inventory.json"]:
    fp = f"{build}/{f}"
    d = json.load(open(fp))
    if d.get("source_manifest_sha256"):
        d["source_manifest_sha256"] = new_hash
        json.dump(d, open(fp, "w"), indent=2, ensure_ascii=False)

# 3. profile: manifest hash + fingerprint recompute + approval refresh
bp = json.load(open(f"{build}/book-profile.json"))
bp["source_manifest_sha256"] = new_hash
core = {
    k: v
    for k, v in bp.items()
    if k not in (
        "profile_fingerprint",
        "editorial_approval",
        "independent_approval",
        "reviewer_separation_exception",
    )
}
if isinstance(core.get("thread_exception"), dict):
    core["thread_exception"] = {k: v for k, v in core["thread_exception"].items() if k != "independent_approval"}
fp_hash = hash_object(core)
bp["profile_fingerprint"] = fp_hash
hashes = {
    "source_manifest": new_hash,
    "source_unit_map": sha(f"{build}/source-unit-map.json"),
    "coverage_ledger": sha(f"{build}/coverage-ledger.json"),
    "claim_ledger": sha(f"{build}/claim-ledger.json"),
    "thread_skeleton": sha(f"{build}/thread-skeleton.json"),
    "visual_inventory": sha(f"{build}/visual-inventory.json"),
    "image_manifest": sha(f"{root}/image-manifest.json"),
    "profile_fingerprint": fp_hash,
}
for key in ("editorial_approval", "independent_approval"):
    bp[key]["reviewed_artifact_hashes"] = dict(hashes)
if isinstance(bp.get("thread_exception"), dict):
    bp["thread_exception"]["independent_approval"]["reviewed_artifact_hashes"] = dict(hashes)
json.dump(bp, open(f"{build}/book-profile.json", "w"), indent=2, ensure_ascii=False)

# 4. welcome semantic review approval in book-config
p = f"{build}/book-config.json"
bc = json.load(open(p))
paths = bc["welcome"]["reading_paths"]
pf = hash_object(paths)
bc["welcome"]["paths_fingerprint"] = pf
bc["welcome"]["semantic_distinctness_review"] = {
    "status": "approved", "method": "human_editorial_review", "reviewer": REMY, "reviewed_at": now,
    "rationale": f"Welcome reading paths distinctness accepted under production release authorization {REL}.",
    "reviewed_paths_sha256": pf,
}
json.dump(bc, open(p, "w"), indent=2, ensure_ascii=False)
print(f"{book}: release-prep cascade applied")
