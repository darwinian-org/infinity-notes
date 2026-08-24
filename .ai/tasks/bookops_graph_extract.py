#!/usr/bin/env python3
"""Compatibility notice for the retired prose-only BookOps graph extractor."""

import sys

sys.stderr.write(
    "bookops_graph_extract.py is retired. The factory blueprint, execution graph, and dashboard "
    "are generated together from capability and runtime evidence. Run "
    "`pnpm bookops:views -- --help`.\n"
)
raise SystemExit(2)
