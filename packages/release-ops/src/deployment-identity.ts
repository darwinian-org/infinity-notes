import {execFileSync} from "node:child_process";

export interface DeploymentIdentityObservation {
  reviewedCommitSha: string;
  localCommitSha: string;
  worktreeClean: boolean;
  workerCommitSha: string | null;
  workerBuildId: string | null;
  pagesCommitSha: string | null;
  pagesBuildId: string | null;
}

export interface DeploymentIdentityProblem {
  rule: "reviewed-commit-invalid" | "dirty-worktree" | "local-reviewed-mismatch" |
    "worker-identity-missing" | "worker-reviewed-mismatch" |
    "pages-identity-missing" | "pages-reviewed-mismatch";
  detail: string;
}

const fullGitSha = /^[a-f0-9]{40,64}$/;

export function verifyDeploymentIdentity(observation: DeploymentIdentityObservation): {
  ok: boolean;
  problems: DeploymentIdentityProblem[];
} {
  const problems: DeploymentIdentityProblem[] = [];
  if (!fullGitSha.test(observation.reviewedCommitSha)) {
    problems.push({rule: "reviewed-commit-invalid", detail: "reviewed commit must be a full hexadecimal Git object id"});
  }
  if (!observation.worktreeClean) {
    problems.push({rule: "dirty-worktree", detail: "tracked source has unreviewed changes"});
  }
  if (observation.localCommitSha !== observation.reviewedCommitSha) {
    problems.push({rule: "local-reviewed-mismatch", detail: "local HEAD does not equal the reviewed commit"});
  }
  if (!observation.workerCommitSha || !observation.workerBuildId) {
    problems.push({rule: "worker-identity-missing", detail: "Worker did not expose a complete commit and build identity"});
  } else if (observation.workerCommitSha !== observation.reviewedCommitSha) {
    problems.push({rule: "worker-reviewed-mismatch", detail: "Worker commit does not equal the reviewed commit"});
  }
  if (!observation.pagesCommitSha || !observation.pagesBuildId) {
    problems.push({rule: "pages-identity-missing", detail: "Pages did not expose a complete commit and build identity"});
  } else if (observation.pagesCommitSha !== observation.reviewedCommitSha) {
    problems.push({rule: "pages-reviewed-mismatch", detail: "Pages commit does not equal the reviewed commit"});
  }
  return {ok: problems.length === 0, problems};
}

export interface ObserveDeploymentIdentityInput {
  repoRoot: string;
  reviewedCommitSha: string;
  workerUrl: string;
  pagesUrl: string;
  fetcher?: (url: string, init?: RequestInit) => Promise<Response>;
  runGit?: (args: string[], cwd: string) => string;
}

export async function observeDeploymentIdentity(input: ObserveDeploymentIdentityInput): Promise<DeploymentIdentityObservation> {
  const fetcher = input.fetcher ?? fetch;
  const runGit = input.runGit ?? ((args, cwd) => {
    return execFileSync("git", args, {cwd, encoding: "utf8"}).trim();
  });
  const localCommitSha = runGit(["rev-parse", "HEAD"], input.repoRoot).trim();
  const worktreeClean = runGit(["status", "--porcelain", "--untracked-files=no"], input.repoRoot).trim() === "";
  const [workerResponse, pagesResponse] = await Promise.all([
    fetcher(`${input.workerUrl.replace(/\/+$/u, "")}/api/health`),
    fetcher(`${input.pagesUrl.replace(/\/+$/u, "")}/`),
  ]);
  if (!workerResponse.ok) throw new Error(`Worker identity endpoint failed ${workerResponse.status}`);
  if (!pagesResponse.ok) throw new Error(`Pages identity endpoint failed ${pagesResponse.status}`);
  const worker = await workerResponse.json() as {worker_build_sha?: unknown; worker_build_id?: unknown};
  const html = await pagesResponse.text();
  const meta = (name: string) => html.match(new RegExp(`<meta\\s+name=["']${name}["']\\s+content=["']([^"']+)["']`, "iu"))?.[1] ?? null;
  return {reviewedCommitSha: input.reviewedCommitSha, localCommitSha, worktreeClean,
    workerCommitSha: typeof worker.worker_build_sha === "string" ? worker.worker_build_sha : null,
    workerBuildId: typeof worker.worker_build_id === "string" ? worker.worker_build_id : null,
    pagesCommitSha: meta("infinity-notes-build-sha"), pagesBuildId: meta("infinity-notes-build-id")};
}
