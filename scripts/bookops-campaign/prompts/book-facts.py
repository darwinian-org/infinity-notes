#!/usr/bin/env python3
"""Print the placeholder values a wave prompt needs for one book.

Usage: python3 scripts/bookops-campaign/prompts/book-facts.py <book-id>
"""
import hashlib
import json
import sys

book = sys.argv[1]
path = f"examples/{book}/book-build/source-manifest.json"
manifest = json.load(open(path))
files = manifest["files"]
print(f"BOOK          {book}")
print(f"UNITS         {len(files)}")
print(f"SUBSTANTIVE   {sum(1 for f in files if f.get('classification') == 'substantive')}")
print(f"WORDS         {manifest.get('word_count')}")
print(f"MANIFEST_SHA  {hashlib.sha256(open(path, 'rb').read()).hexdigest()}")
print(f"FINGERPRINT   {manifest['corpus_sha256']}")
print(f"EXAMPLE_PATH  {files[0]['path']}")
