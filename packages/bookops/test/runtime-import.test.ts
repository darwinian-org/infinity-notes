import {describe, expect, it} from "vitest";
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {applyRuntimeImport, planRuntimeImport} from "../src/migrations/import-runtime.ts";

describe("private runtime import", () => {
  it("plans and no-clobber imports only missing durable history", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-runtime-import-"));
    try {
      const source = join(root, "source");
      const target = join(root, "target");
      for (const path of ["attempts/a.json", "blockers/b.json", "views/fleet-status.json",
        "coordinator/ownership.json", "leases/books/x.json"]) {
        mkdirSync(join(source, path, ".."), {recursive: true});
        writeFileSync(join(source, path), `${path}\n`);
      }
      mkdirSync(join(target, "attempts"), {recursive: true});
      writeFileSync(join(target, "attempts/a.json"), "attempts/a.json\n");
      const plan = planRuntimeImport({sourceRoot: source, targetRoot: target});
      expect(plan.copy.map((entry) => entry.path)).toEqual(["blockers/b.json"]);
      expect(plan.retain_identical.map((entry) => entry.path)).toEqual(["attempts/a.json"]);
      expect(plan.excluded.map((entry) => entry.path)).toEqual([
        "coordinator/ownership.json", "leases/books/x.json", "views/fleet-status.json",
      ]);
      expect(plan.conflicts).toEqual([]);
      expect(applyRuntimeImport({sourceRoot: source, targetRoot: target, reviewedPlan: plan})).toEqual({copied: 1});
      expect(readFileSync(join(target, "blockers/b.json"), "utf8")).toBe("blockers/b.json\n");
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("refuses a conflicting durable record before any write", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-runtime-import-"));
    try {
      const source = join(root, "source");
      const target = join(root, "target");
      mkdirSync(join(source, "attempts"), {recursive: true});
      mkdirSync(join(target, "attempts"), {recursive: true});
      writeFileSync(join(source, "attempts/a.json"), "source\n");
      writeFileSync(join(target, "attempts/a.json"), "target\n");
      const plan = planRuntimeImport({sourceRoot: source, targetRoot: target});
      expect(plan.conflicts.map((entry) => entry.path)).toEqual(["attempts/a.json"]);
      expect(() => applyRuntimeImport({sourceRoot: source, targetRoot: target, reviewedPlan: plan}))
        .toThrow(/conflict/i);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
