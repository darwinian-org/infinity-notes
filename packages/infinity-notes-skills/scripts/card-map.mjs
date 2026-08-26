// ABOUTME: Declares the package-owned capability Card source and its modern skill set.
// ABOUTME: Shared by the sync and validation scripts.

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));

export const MODERN_SKILLS = [
  "setup-infinity-notes-project",
  "author-infinity-notes-book",
  "audit-infinity-notes-book",
  "publish-infinity-notes-book",
];

// The single supported capability Card source. Compatibility skills are no
// longer a supported install surface.
export const cardMaps = [
  {
    name: "@darwinian-org/infinity-notes",
    slug: "infinity-notes",
    cardDir: join(rootDir, "cards", "infinity-notes"),
    targetDir: join(rootDir, "cards", "infinity-notes", "skills"),
    skills: MODERN_SKILLS,
  },
];
