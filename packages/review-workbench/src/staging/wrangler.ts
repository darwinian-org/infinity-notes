import {spawnSync} from "node:child_process";

export interface PreviewSnapshotIdentity {snapshot_id: string; book_id: string; expires_at: string}
export interface WranglerResult {status: number | null; stdout: string; stderr: string}
export type WranglerRunner = (args: string[], env: Record<string, string | undefined>) => WranglerResult;

export interface PreviewDeploymentPlan {
  schema_version: 1;
  status: "planned";
  deployment_name: string;
  snapshot_id: string;
  expires_at: string;
  args: string[];
}

const safeName = (value: string): boolean => /^[a-z0-9][a-z0-9-]{0,62}$/u.test(value);
const safeId = (value: string): boolean => /^[a-z0-9][a-z0-9-]{0,127}$/u.test(value);

function defaultRunner(args: string[], env: Record<string, string | undefined>): WranglerResult {
  const result = spawnSync("pnpm", ["--filter", "@infinity-notes/review-workbench", "exec", "wrangler", ...args],
    {encoding: "utf8", env: {...process.env, ...env}});
  return {status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? ""};
}

export function planPreviewDeployment({snapshot, configPath, assetsPath}: {
  snapshot: PreviewSnapshotIdentity;
  configPath: string;
  assetsPath?: string;
}): PreviewDeploymentPlan {
  if (!safeId(snapshot.book_id) || !/^[a-f0-9]{64}$/u.test(snapshot.snapshot_id) ||
    Number.isNaN(Date.parse(snapshot.expires_at))) throw new Error("preview snapshot identity is invalid");
  const book = snapshot.book_id.slice(0, 30).replace(/-+$/u, "");
  const deploymentName = `infinity-notes-review-${book}-${snapshot.snapshot_id.slice(0, 10)}`;
  if (!safeName(deploymentName)) throw new Error("preview deployment name is invalid");
  return {schema_version: 1, status: "planned", deployment_name: deploymentName,
    snapshot_id: snapshot.snapshot_id, expires_at: snapshot.expires_at,
    args: ["deploy", "--config", configPath, "--name", deploymentName,
      ...(assetsPath ? ["--assets", assetsPath] : []),
      "--var", `PREVIEW_EXPIRES_AT:${snapshot.expires_at}`, "--var", `SNAPSHOT_ID:${snapshot.snapshot_id}`]};
}

export function runPreviewDeployment({plan, env, runner = defaultRunner}: {
  plan: PreviewDeploymentPlan;
  env: Record<string, string | undefined>;
  runner?: WranglerRunner;
}): {status: "deployed"; deployment_name: string; url: string | null} {
  if (!env.CLOUDFLARE_API_TOKEN?.trim()) throw new Error("preview deployment requires CLOUDFLARE_API_TOKEN in the environment");
  if (plan.args.some((arg) => /token|authorization|bearer/iu.test(arg))) throw new Error("credentials are forbidden in Wrangler arguments");
  const result = runner([...plan.args], {...env});
  if (result.status !== 0) throw new Error(`Wrangler preview deployment failed: ${result.stderr.trim() || "unknown error"}`);
  const url = result.stdout.match(/https:\/\/[^\s]+/u)?.[0] ?? null;
  return {status: "deployed", deployment_name: plan.deployment_name, url};
}

export function closePreviewDeployment({deploymentName, env, runner = defaultRunner}: {
  deploymentName: string;
  env: Record<string, string | undefined>;
  runner?: WranglerRunner;
}): {status: "closed"; deployment_name: string; already_absent: boolean} {
  if (!safeName(deploymentName) || !deploymentName.startsWith("infinity-notes-review-")) {
    throw new Error("preview deployment name is unsafe");
  }
  if (!env.CLOUDFLARE_API_TOKEN?.trim()) throw new Error("preview deletion requires CLOUDFLARE_API_TOKEN in the environment");
  const result = runner(["delete", "--name", deploymentName, "--force"], {...env});
  const absent = result.status !== 0 && /not found|does not exist|unknown worker/iu.test(result.stderr);
  if (result.status !== 0 && !absent) throw new Error(`Wrangler preview close failed: ${result.stderr.trim() || "unknown error"}`);
  return {status: "closed", deployment_name: deploymentName, already_absent: absent};
}
