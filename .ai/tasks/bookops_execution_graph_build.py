#!/usr/bin/env python3
"""Compatibility notice for the retired prose-only BookOps graph builder."""

import sys

sys.stderr.write(
    "bookops_execution_graph_build.py is retired. The canonical three-view generator is "
    "`pnpm bookops:views`. Run `pnpm bookops:views -- --help` for required "
    "evidence inputs.\n"
)
raise SystemExit(2)
