import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {describe, expect, it} from "vitest";
import {recordReviewPreview, reviewPreview, settleReviewPreview} from "../src/reviews/preview-store.ts";

describe("review preview store", () => {
  it("records one exact active deployment and settles it idempotently", () => {
    const root = mkdtempSync(join(tmpdir(), "review-preview-store-"));
    try {
      const active = recordReviewPreview(root, {presentation_id: "book-a", packet_id: "a".repeat(64),
        snapshot_id: "b".repeat(64), deployment_name: "infinity-notes-review-book-a-bbbbbbbbbb",
        url: "https://preview.example", expires_at: "2026-08-28T00:00:00.000Z",
        created_at: "2026-08-25T00:00:00.000Z"});
      expect(active.status).toBe("active");
      expect(reviewPreview(root, "book-a")).toEqual(active);
      expect(settleReviewPreview(root, "book-a", "2026-08-25T01:00:00.000Z")).toMatchObject({status: "closed"});
      expect(settleReviewPreview(root, "book-a", "2026-08-25T02:00:00.000Z")).toMatchObject({status: "closed"});
    } finally { rmSync(root, {recursive: true, force: true}); }
  });

  it("rejects a second active deployment for the same presentation", () => {
    const root = mkdtempSync(join(tmpdir(), "review-preview-store-"));
    const input = {presentation_id: "book-a", packet_id: "a".repeat(64), snapshot_id: "b".repeat(64),
      deployment_name: "infinity-notes-review-book-a-bbbbbbbbbb", url: "https://preview.example",
      expires_at: "2026-08-28T00:00:00.000Z", created_at: "2026-08-25T00:00:00.000Z"};
    try {
      recordReviewPreview(root, input);
      expect(() => recordReviewPreview(root, {...input, packet_id: "c".repeat(64)})).toThrow(/active/i);
    } finally { rmSync(root, {recursive: true, force: true}); }
  });
});
