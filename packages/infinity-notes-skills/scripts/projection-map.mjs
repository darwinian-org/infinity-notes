// ABOUTME: Declares generated project-agent skill projections from canonical sources.
// ABOUTME: Keeps projection ownership explicit and separate from card compatibility bundles.

import { resolve } from "node:path";

import { rootDir as packageRoot } from "./card-map.mjs";

export const repositoryRoot = resolve(packageRoot, "..", "..");

export const MODERN_PROJECT_SKILLS = [
  "setup-infinity-notes-project",
  "author-infinity-notes-book",
  "audit-infinity-notes-book",
  "publish-infinity-notes-book",
];

// The package owns only the .agents/skills projection. drwn owns .claude
// and .codex materialization; the package never writes those paths.
export const projectProjections = [
  {
    name: "agents",
    sourceRoot: resolve(packageRoot, "skills"),
    targetRoot: resolve(repositoryRoot, ".agents", "skills"),
    skills: MODERN_PROJECT_SKILLS,
  },
];
