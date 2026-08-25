import {describe, expect, it, vi} from "vitest";
import {closePreviewDeployment, planPreviewDeployment, runPreviewDeployment} from "../src/staging/wrangler";

const snapshot = {snapshot_id: "a".repeat(64), book_id: "book-a", expires_at: "2026-08-28T00:00:00.000Z"};

describe("Wrangler preview lifecycle", () => {
  it("builds an exact credential-free deployment plan", () => {
    const plan = planPreviewDeployment({snapshot, configPath: "packages/review-workbench/wrangler.toml", assetsPath: "/tmp/review-assets"});
    expect(plan.deployment_name).toBe("infinity-notes-review-book-a-aaaaaaaaaa");
    expect(plan.args).toContain("PREVIEW_EXPIRES_AT:2026-08-28T00:00:00.000Z");
    expect(plan.args).toContain("/tmp/review-assets");
    expect(plan.args.join(" ")).not.toMatch(/token|authorization|bearer/i);
  });

  it("keeps long book preview names within Cloudflare's 54-character limit", () => {
    const plan = planPreviewDeployment({snapshot: {...snapshot,
      book_id: "the-communist-manifesto-with-a-long-edition-name"}, configPath: "wrangler.toml"});
    expect(plan.deployment_name.length).toBeLessThanOrEqual(54);
    expect(plan.deployment_name).toMatch(/^infinity-notes-review-[a-z0-9-]+-[a-f0-9]{10}$/);
  });

  it("inherits the environment token without putting it in arguments", () => {
    const runner = vi.fn((_args: string[], _env: Record<string, string | undefined>) =>
      ({status: 0, stdout: "https://preview.example", stderr: ""}));
    const result = runPreviewDeployment({plan: planPreviewDeployment({snapshot, configPath: "wrangler.toml"}),
      env: {CLOUDFLARE_API_TOKEN: "secret-value"}, runner});
    expect(result.status).toBe("deployed");
    expect(runner.mock.calls[0]?.[0].join(" ")).not.toContain("secret-value");
    expect(runner.mock.calls[0]?.[1].CLOUDFLARE_API_TOKEN).toBe("secret-value");
  });

  it("uses Wrangler's configured credential provider when no environment secret is supplied", () => {
    const runner = vi.fn((_args: string[], _env: Record<string, string | undefined>) =>
      ({status: 0, stdout: "https://preview.example", stderr: ""}));
    expect(runPreviewDeployment({plan: planPreviewDeployment({snapshot, configPath: "wrangler.toml"}),
      env: {}, runner})).toMatchObject({status: "deployed", url: "https://preview.example"});
    expect(runner).toHaveBeenCalledOnce();
  });

  it("treats an already absent exact deployment as idempotently closed", () => {
    const runner = vi.fn((_args: string[], _env: Record<string, string | undefined>) =>
      ({status: 1, stdout: "", stderr: "Worker not found"}));
    expect(closePreviewDeployment({deploymentName: "infinity-notes-review-book-a-aaaaaaaaaa",
      env: {CLOUDFLARE_API_TOKEN: "secret-value"}, runner}))
      .toMatchObject({status: "closed", already_absent: true});
  });

  it("uses Wrangler's configured credential provider for deletion", () => {
    const runner = vi.fn((_args: string[], _env: Record<string, string | undefined>) =>
      ({status: 0, stdout: "", stderr: ""}));
    expect(closePreviewDeployment({deploymentName: "infinity-notes-review-book-a-aaaaaaaaaa",
      env: {}, runner})).toMatchObject({status: "closed", already_absent: false});
    expect(runner).toHaveBeenCalledOnce();
  });

  it("rejects unsafe deployment names before invoking Wrangler", () => {
    const runner = vi.fn((_args: string[], _env: Record<string, string | undefined>) =>
      ({status: 0, stdout: "", stderr: ""}));
    expect(() => closePreviewDeployment({deploymentName: "../production", env: {}, runner})).toThrow(/deployment name/i);
    expect(runner).not.toHaveBeenCalled();
  });
});
