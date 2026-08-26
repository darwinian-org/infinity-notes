import {describe, expect, it} from "vitest";
import {layoutArgumentGraph} from "./layout";

describe("argument graph layout", () => {
  it("lays out one root and preserves parent-first depth", () => {
    const layout = layoutArgumentGraph([
      {threadId: "root", name: "Root", claimId: "C1", parentThreadId: null, relationship: null, depth: 1, approvalStatus: "candidate"},
      {threadId: "a", name: "A", claimId: "C2", parentThreadId: "root", relationship: "supports", depth: 2, approvalStatus: "candidate"},
      {threadId: "b", name: "B", claimId: "C3", parentThreadId: "a", relationship: "qualifies", depth: 3, approvalStatus: "candidate"},
    ]);
    expect(layout.rootId).toBe("root");
    expect(layout.levels.map((level) => level.map((node) => node.threadId))).toEqual([["root"], ["a"], ["b"]]);
  });

  it("rejects multiple roots and missing parents", () => {
    expect(() => layoutArgumentGraph([
      {threadId: "a", name: "A", claimId: "C1", parentThreadId: null, relationship: null, depth: 1, approvalStatus: "candidate"},
      {threadId: "b", name: "B", claimId: "C2", parentThreadId: null, relationship: null, depth: 1, approvalStatus: "candidate"},
    ])).toThrow(/one root/i);
    expect(() => layoutArgumentGraph([
      {threadId: "a", name: "A", claimId: "C1", parentThreadId: "missing", relationship: "supports", depth: 2, approvalStatus: "candidate"},
    ])).toThrow(/parent|root/i);
  });
});
