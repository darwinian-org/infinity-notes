import assert from "node:assert/strict";
import test from "node:test";

import {compareSweep, formatSweep} from "./milestone-sweep.mjs";

const baseline = {
  generated_at: "2026-09-05T00:00:00.000Z",
  rows: [
    {id: "steady", milestone: "release-eligible", blocker: null},
    {id: "also-steady", milestone: "rendered", blocker: "decoder-accepted"},
  ],
};

test("a sweep passes when every book derives what the baseline recorded", () => {
  const result = compareSweep({
    baseline,
    derived: [
      {id: "steady", milestone: "release-eligible", blocker: null},
      {id: "also-steady", milestone: "rendered", blocker: "decoder-accepted"},
    ],
  });
  assert.equal(result.status, "unchanged");
  assert.equal(result.unchanged.length, 2);
  assert.deepEqual(result.moved, []);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.added, []);
});

test("a sweep fails and names the book when a milestone moves in either direction", () => {
  const result = compareSweep({
    baseline,
    derived: [
      {id: "steady", milestone: "rendered", blocker: "decoder-accepted"},
      {id: "also-steady", milestone: "release-eligible", blocker: null},
    ],
  });
  assert.equal(result.status, "moved");
  assert.equal(result.moved.length, 2);
  const regressed = result.moved.find((row) => row.id === "steady");
  assert.equal(regressed.from, "release-eligible");
  assert.equal(regressed.to, "rendered");
  assert.equal(regressed.direction, "regressed");
  const advanced = result.moved.find((row) => row.id === "also-steady");
  assert.equal(advanced.direction, "advanced");
  // The report must name the book and both milestones, so a failure is actionable.
  const text = formatSweep(result);
  assert.match(text, /steady: release-eligible → rendered/);
});

test("a book that vanished from the workspace is a failure, and a new book is reported without failing", () => {
  const result = compareSweep({
    baseline,
    derived: [
      {id: "steady", milestone: "release-eligible", blocker: null},
      {id: "brand-new", milestone: "mapped", blocker: "gap-accepted"},
    ],
  });
  assert.equal(result.status, "moved", "a missing book must fail the sweep");
  assert.deepEqual(result.missing, ["also-steady"]);
  assert.deepEqual(result.added.map((row) => row.id), ["brand-new"]);
  assert.deepEqual(result.moved, [], "a book absent from the baseline has not moved");
});

test("the sweep reports a derivation that threw rather than counting it as unchanged", () => {
  const result = compareSweep({
    baseline,
    derived: [
      {id: "steady", milestone: "release-eligible", blocker: null},
      {id: "also-steady", error: "loadCanonicalContext failed"},
    ],
  });
  assert.equal(result.status, "moved");
  assert.deepEqual(result.failed.map((row) => row.id), ["also-steady"]);
  assert.match(formatSweep(result), /also-steady.*loadCanonicalContext failed/);
});
