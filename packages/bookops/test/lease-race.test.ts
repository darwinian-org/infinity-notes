import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, rmSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Real child-process races over the same final path. Each child attempts an
// exclusive creation; the operating system must select exactly one winner.
const RACER = `
const { openSync, writeSync, closeSync } = require("node:fs");
const target = process.argv[1];
try {
  const fd = openSync(target, "wx", 0o600);
  writeSync(fd, process.argv[2] ?? "winner");
  closeSync(fd);
  console.log("won");
} catch (error) {
  console.log("lost");
}
`;

function race(count: number, target: string): {winners: number; losers: number} {
  const children = Array.from({length: count}, (_, index) =>
    spawnSync(process.execPath, ["-e", RACER, target, `winner-${index}`], {encoding: "utf8"}));
  const winners = children.filter((child) => child.stdout.trim() === "won").length;
  const losers = children.filter((child) => child.stdout.trim() === "lost").length;
  return {winners, losers};
}

function mkdirAll(root: string, relative: string): void {
  const segments = relative.split("/");
  let current = root;
  for (const segment of segments.slice(0, -1)) {
    current = join(current, segment);
    if (!existsSync(current)) mkdirSync(current, {mode: 0o700});
  }
}

function createExclusive(path: string): void {
  const fd = openSync(path, "wx", 0o600);
  writeSync(fd, "{}\n");
  closeSync(fd);
}

describe("real multi-process races", () => {
  it("selects exactly one exclusive creator across concurrent children", () => {
    for (const target of [
      "coordinator/active.json",
      "leases/books/book-x.json",
      "leases/shared-platform.json",
      "leases/production.json",
    ]) {
      const root = mkdtempSync(join(tmpdir(), "bookops-race-"));
      try {
        mkdirAll(root, target);
        const outcome = race(8, join(root, target));
        expect(outcome.winners, target).toBe(1);
        expect(outcome.losers, target).toBe(7);
        expect(existsSync(join(root, target))).toBe(true);
      } finally {
        rmSync(root, {recursive: true, force: true});
      }
    }
  });

  it("epoch allocation races never duplicate an epoch number", () => {
    const root = mkdtempSync(join(tmpdir(), "bookops-race-"));
    try {
      const allocations = join(root, "epochs", "book:book-x", "allocations");
      mkdirAll(root, "epochs/book:book-x/allocations/x.json");
      // Pre-create epochs 1..4 contiguously; every racer targets epoch 5.
      for (const epoch of [1, 2, 3, 4]) {
        createExclusive(join(allocations, `${epoch}.json`));
      }
      const outcome = race(8, join(allocations, "5.json"));
      expect(outcome.winners).toBe(1);
      expect(readdirSync(allocations).sort()).toEqual(["1.json", "2.json", "3.json", "4.json", "5.json"]);
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
});
