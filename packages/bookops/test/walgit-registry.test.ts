import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  listWalgitPresentations,
  recordWalgitPresentation,
  setWalgitPresentationStatus,
  showWalgitPresentation,
} from "../src/stores/registry.ts";

const NOW = "2026-09-06T00:00:00.000Z";
const PACKET = "a".repeat(64);
const SHA = "b".repeat(40);
const tempRoot = () => mkdtempSync(join(tmpdir(), "bookops-walgit-registry-"));
const observed = (extra: Record<string, unknown> = {}) => ({
  presentation_id: "the-little-prince",
  repository: "books/the-little-prince.git",
  principal: "rem-01",
  walgit_sha: SHA,
  packet_sha256: PACKET,
  observed_at: NOW,
  status: "observed",
  status_reason: "contributor packet observed by the publish job",
  adopted_workspace_root: null,
  ...extra,
});

describe("walgit registry", () => {
  it("gives a book that exists only as a packet an identity before it is adopted", () => {
    const root = tempRoot();
    try {
      // the-little-prince is live and release-eligible yet appears in no local registry,
      // because it arrived through the contributor lane rather than as a workspace.
      recordWalgitPresentation(root, observed());
      expect(listWalgitPresentations(root)).toEqual(["the-little-prince"]);
      const record = showWalgitPresentation(root, "the-little-prince");
      expect(record?.principal).toBe("rem-01");
      expect(record?.walgit_sha).toBe(SHA);
      expect(record?.adopted_workspace_root).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("records adoption as a status change that names the workspace the packet became", () => {
    const root = tempRoot();
    try {
      recordWalgitPresentation(root, observed());
      setWalgitPresentationStatus(root, "the-little-prince", "adopted", "adopted into a canonical workspace", "examples/the-little-prince");
      const record = showWalgitPresentation(root, "the-little-prince");
      expect(record?.status).toBe("adopted");
      expect(record?.adopted_workspace_root).toBe("examples/the-little-prince");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("refuses a status outside the lane's vocabulary and a record naming a reviewer", () => {
    const root = tempRoot();
    try {
      recordWalgitPresentation(root, observed({ status: "published" }));
      expect(() => showWalgitPresentation(root, "the-little-prince")).toThrow(/status/);

      // Registry membership is never review evidence; the store refuses to carry one.
      expect(() =>
        recordWalgitPresentation(root, observed({ presentation_id: "book-y", reviewer: {identity: "someone"} })),
      ).toThrow(/reviewer identities/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
