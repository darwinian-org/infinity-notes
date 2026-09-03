// ABOUTME: Tests the release-ops entry point for the shared stable-pointer digest.
// ABOUTME: Ensures TS consumers get the single scripts-level implementation, not a copy.
import { describe, expect, it } from "vitest";
import { stablePointer, stablePointerSha256 } from "../src/pointer.ts";

describe("stable pointer helper (release-ops entry)", () => {
  it("strips book_index and leaves every other key in place", () => {
    const stripped = stablePointer({schema_version: 1, book_index: {a: "b"}, layers: [], base_prefix: "x"});
    expect(stripped).toEqual({schema_version: 1, layers: [], base_prefix: "x"});
    expect(Object.keys(stripped!)).toEqual(["schema_version", "layers", "base_prefix"]);
  });

  it("returns null for a non-object pointer and never throws", () => {
    expect(stablePointer(null)).toBeNull();
    expect(stablePointer("pointer")).toBeNull();
  });

  it("yields a 64-hex digest that ignores the index", () => {
    const a = stablePointerSha256({schema_version: 1, layers: [], base_prefix: "x"});
    const b = stablePointerSha256({schema_version: 1, layers: [], base_prefix: "x", book_index: {k: "v"}});
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(b);
  });
});
