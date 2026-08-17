// ABOUTME: Declares which canonical skills are bundled into each card source.
// ABOUTME: Shared by the sync and validation scripts.

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));

export const NOTES_SKILLS = [
  "scaffold-platform",
  "create-book",
  "capture-epub",
  "author-notes",
  "deploy-book",
];

export const cardMaps = [
  {
    name: "@infinity-notes/notes-skills",
    slug: "notes-skills",
    cardDir: join(rootDir, "cards", "notes-skills"),
    targetDir: join(rootDir, "cards", "notes-skills", "skills"),
    skills: NOTES_SKILLS,
  },
];
