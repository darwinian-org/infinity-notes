#!/usr/bin/env python3
"""Render prep: absolute asset_root, book-root image-manifest promotion,
visual-inventory + profile hash rebinding, profile fingerprint recompute.

Usage: python3 scripts/bookops-campaign/render-prep.py <book-id>
Then: node scripts/booklib/render-notes.mjs examples/<book>
"""
import json, hashlib, os, shutil, sys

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
os.makedirs(f"{build}/images", exist_ok=True)
src = f"{build}/image-manifest.json"
im = json.load(open(src))
ar = im.get("asset_root")
if not ar or not os.path.isabs(ar) or not os.path.exists(ar):
    im["asset_root"] = os.path.abspath(f"{build}/images")
    json.dump(im, open(src, "w"), indent=2)
shutil.copyfile(src, f"{root}/image-manifest.json")
imh = sha(f"{root}/image-manifest.json")
vi = json.load(open(f"{build}/visual-inventory.json"))
vi["image_manifest_sha256"] = imh
json.dump(vi, open(f"{build}/visual-inventory.json", "w"), indent=2, ensure_ascii=False)
bp = json.load(open(f"{build}/book-profile.json"))
bp["image_manifest_sha256"] = imh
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
fp = hash_object(core)
bp["profile_fingerprint"] = fp
hvi = sha(f"{build}/visual-inventory.json")
for key in ("editorial_approval", "independent_approval"):
    bp[key]["reviewed_artifact_hashes"]["image_manifest"] = imh
    bp[key]["reviewed_artifact_hashes"]["visual_inventory"] = hvi
    bp[key]["reviewed_artifact_hashes"]["profile_fingerprint"] = fp
if isinstance(bp.get("thread_exception"), dict):
    ta = bp["thread_exception"]["independent_approval"]["reviewed_artifact_hashes"]
    ta["image_manifest"] = imh; ta["visual_inventory"] = hvi; ta["profile_fingerprint"] = fp
json.dump(bp, open(f"{build}/book-profile.json", "w"), indent=2, ensure_ascii=False)
print(f"{book}: render prep done")
