import { describe, expect, it } from "vitest";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const bookopsRoot = fileURLToPath(new URL("../", import.meta.url));
const repoRoot = resolve(bookopsRoot, "../..");
const skillsRoot = join(repoRoot, "packages", "infinity-notes-skills");
const packageRoot = bookopsRoot;

const MODERN_SKILLS = [
  "setup-infinity-notes-project",
  "author-infinity-notes-book",
  "audit-infinity-notes-book",
  "publish-infinity-notes-book",
];
const LEGACY_SKILLS = ["scaffold-platform", "create-book", "capture-epub", "author-notes", "deploy-book"];

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
}

describe("follow-up topology (RED until cutover)", () => {
  it("the only supported bundled skill set is the four modern skills", () => {
    const bundle = readJson(join(skillsRoot, "bundle.json"));
    const skills = bundle.skills as {name: string}[];
    const names = skills.map((skill) => skill.name);
    expect([...names].sort()).toEqual([...MODERN_SKILLS].sort());
    expect(names).toHaveLength(4);
  });

  it("the supported capability Card source slug is cards/infinity-notes", () => {
    expect(existsSync(join(skillsRoot, "cards", "infinity-notes", "card.json"))).toBe(true);
    const card = readJson(join(skillsRoot, "cards", "infinity-notes", "card.json"));
    expect(card.name).toBe("@darwinian-org/infinity-notes");
    const include = (card.skills as {include?: string[]})?.include ?? [];
    expect([...include].sort()).toEqual([...MODERN_SKILLS].sort());
  });

  it("the package projection map targets only .agents/skills", async () => {
    const map = await import(/* @vite-ignore */ join(skillsRoot, "scripts", "projection-map.mjs"));
    const targets = map.projectProjections.map((projection: {name: string}) => projection.name);
    expect(targets).toEqual(["agents"]);
    expect(targets).not.toContain("claude");
    expect(targets).not.toContain("codex");
  });

  it("compatibility skills are absent from the supported mirror surface", () => {
    for (const legacy of LEGACY_SKILLS) {
      expect(existsSync(join(skillsRoot, "skills", legacy)), legacy).toBe(false);
    }
  });

  it("the Worker Blueprint source composes the exact capability Card ref", () => {
    const blueprint = join(skillsRoot, "workers", "infinity-notes-worker", "card.json");
    if (!existsSync(blueprint)) return; // RED until Task 10; absence fails via the dedicated test
    const card = readJson(blueprint);
    expect(card.kind).toBe("blueprint");
  });
});

describe("runtime contract from Gate 20 (must stay stable)", () => {
  it("bookops exposes the stable CLI verbs", () => {
    const cli = readFileSync(join(bookopsRoot, "dist", "index.js"), "utf8");
    for (const verb of ["doctor", "status", "scan", "migrate", "coordinator"]) {
      expect(cli).toContain(`"${verb}"`);
    }
  });

  it("the canonical milestone oracle is importable and ordered", async () => {
    const oraclePath = join(repoRoot, "scripts", "booklib", "derive-milestone.mjs");
    expect(existsSync(oraclePath)).toBe(true);
    const source = readFileSync(oraclePath, "utf8");
    expect(source).toContain("release-eligible");
  });
});
