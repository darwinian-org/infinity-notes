import { describe, expect, it } from "vitest";
import { existsSync, lstatSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  atomicReplaceRecord,
  exclusiveCreateRecord,
  publishNoClobber,
  reconcileOrphanTemps,
  type Faults,
} from "../src/filesystem/durable-fs.ts";

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "bookops-durable-"));
}

function throwAt(point: string, message = `injected ${point}`): Faults {
  return {[point]: () => { throw new Error(message); }};
}

describe("exclusiveCreateRecord", () => {
  it("creates an immutable record with exact bytes, mode, and read-back", () => {
    const dir = tempDir();
    try {
      const path = join(dir, "record.json");
      exclusiveCreateRecord(path, {a: 1, b: ["x", "y"]});
      const stats = lstatSync(path);
      expect(stats.mode & 0o777).toBe(0o600);
      expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({a: 1, b: ["x", "y"]});
    } finally {
      rmSync(dir, {recursive: true, force: true});
    }
  });

  it("never overwrites an existing path", () => {
    const dir = tempDir();
    try {
      const path = join(dir, "record.json");
      exclusiveCreateRecord(path, {first: true});
      expect(() => exclusiveCreateRecord(path, {second: true})).toThrow();
      expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({first: true});
    } finally {
      rmSync(dir, {recursive: true, force: true});
    }
  });

  it("pre-publication failures leave no final record; post-publication failures leave complete records", () => {
    const absent = ["beforeWrite", "duringWrite", "beforePublish"];
    const complete = ["duringDirFlush", "duringReadBack"];
    for (const point of absent) {
      const dir = tempDir();
      try {
        const path = join(dir, "record.json");
        expect(() => exclusiveCreateRecord(path, {a: 1}, {faults: throwAt(point)})).toThrow(/injected/);
        expect(existsSync(path)).toBe(false);
      } finally {
        rmSync(dir, {recursive: true, force: true});
      }
    }
    for (const point of complete) {
      const dir = tempDir();
      try {
        const path = join(dir, "record.json");
        expect(() => exclusiveCreateRecord(path, {a: 1}, {faults: throwAt(point)})).toThrow(/injected/);
        // The final record exists with complete canonical bytes; it is
        // untrusted until read-back verification, never a partial write.
        expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({a: 1});
      } finally {
        rmSync(dir, {recursive: true, force: true});
      }
    }
  });
});

describe("publishNoClobber", () => {
  it("publishes exactly once with byte-identical content and link count one", () => {
    const dir = tempDir();
    try {
      const path = join(dir, "published.json");
      publishNoClobber(path, {immutable: true});
      expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({immutable: true});
      expect(() => publishNoClobber(path, {immutable: true})).toThrow(/already exists/);
      expect(readdirSync(dir).filter((name) => name.startsWith(".bookops-tmp-"))).toEqual([]);
    } finally {
      rmSync(dir, {recursive: true, force: true});
    }
  });

  it("fails closed when link semantics are unavailable", () => {
    const dir = tempDir();
    try {
      const path = join(dir, "published.json");
      expect(() =>
        publishNoClobber(path, {x: 1}, {linkImpl: () => { throw Object.assign(new Error("nope"), {code: "ENOSYS"}); }}),
      ).toThrow(/unavailable/);
      expect(existsSync(path)).toBe(false);
    } finally {
      rmSync(dir, {recursive: true, force: true});
    }
  });

  it("a crash after publish leaves complete final bytes and a recognized alias that reconciliation removes", () => {
    const dir = tempDir();
    try {
      const path = join(dir, "published.json");
      expect(() => publishNoClobber(path, {complete: true}, {faults: throwAt("afterPublish")})).toThrow(/injected/);
      // The final record is complete...
      expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({complete: true});
      // ...but an orphan temp alias remains.
      const temps = readdirSync(dir).filter((name) => name.startsWith(".bookops-tmp-"));
      expect(temps.length).toBe(1);
      const report = reconcileOrphanTemps(dir);
      expect(report.removedAliases.length).toBe(1);
      const stats = lstatSync(path);
      expect(stats.nlink).toBe(1);
    } finally {
      rmSync(dir, {recursive: true, force: true});
    }
  });

  it("pre-publication failures leave no final path; later failures leave complete records", () => {
    for (const point of ["beforeWrite", "duringWrite", "beforePublish"]) {
      const dir = tempDir();
      try {
        expect(() => publishNoClobber(join(dir, "p.json"), {a: 1}, {faults: throwAt(point)})).toThrow();
        expect(existsSync(join(dir, "p.json"))).toBe(false);
      } finally {
        rmSync(dir, {recursive: true, force: true});
      }
    }
    for (const point of ["duringDirFlush", "duringReadBack"]) {
      const dir = tempDir();
      try {
        expect(() => publishNoClobber(join(dir, "p.json"), {a: 1}, {faults: throwAt(point)})).toThrow();
        expect(JSON.parse(readFileSync(join(dir, "p.json"), "utf8"))).toEqual({a: 1});
      } finally {
        rmSync(dir, {recursive: true, force: true});
      }
    }
  });
});

describe("atomicReplaceRecord", () => {
  it("replaces replaceable records atomically with exact bytes", () => {
    const dir = tempDir();
    try {
      const path = join(dir, "head.json");
      atomicReplaceRecord(path, {epoch: 1});
      atomicReplaceRecord(path, {epoch: 2});
      expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({epoch: 2});
      expect(readdirSync(dir).filter((name) => name.startsWith(".bookops-tmp-"))).toEqual([]);
    } finally {
      rmSync(dir, {recursive: true, force: true});
    }
  });

  it("injected failure before rename leaves the previous record intact", () => {
    const dir = tempDir();
    try {
      const path = join(dir, "head.json");
      atomicReplaceRecord(path, {epoch: 1});
      expect(() => atomicReplaceRecord(path, {epoch: 2}, {faults: throwAt("beforePublish")})).toThrow(/injected/);
      expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({epoch: 1});
    } finally {
      rmSync(dir, {recursive: true, force: true});
    }
  });
});

describe("reconcileOrphanTemps", () => {
  it("surfaces suspicious temporaries instead of deleting them", () => {
    const dir = tempDir();
    try {
      writeFileSync(join(dir, ".bookops-tmp-orphan"), "unmatched\n");
      const report = reconcileOrphanTemps(dir);
      expect(report.suspiciousTemps.length).toBe(1);
      expect(report.removedAliases).toEqual([]);
      expect(existsSync(join(dir, ".bookops-tmp-orphan"))).toBe(true);
    } finally {
      rmSync(dir, {recursive: true, force: true});
    }
  });
});
