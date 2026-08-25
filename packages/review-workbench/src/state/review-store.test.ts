import {beforeEach, describe, expect, it} from "vitest";
import {loadReviewDraft, saveReviewDraft} from "./review-store";

describe("packet-keyed review drafts", () => {
  beforeEach(() => localStorage.clear());

  it("restores a draft only for its exact packet", () => {
    saveReviewDraft("packet-a", {identity: "Human", role: "reviewer", rationale: "Bound rationale", materialConfirmed: true});
    expect(loadReviewDraft("packet-a")).toMatchObject({identity: "Human", materialConfirmed: true});
    expect(loadReviewDraft("packet-b")).toBeNull();
  });

  it("ignores malformed local storage instead of widening trust", () => {
    localStorage.setItem("bookops-review:draft:packet-a", "not-json");
    expect(loadReviewDraft("packet-a")).toBeNull();
  });
});
