import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {reconcileLiveCatalog, validateCuration, type LiveCatalogDecision} from "./curation.ts";
import {observeDeploymentIdentity, verifyDeploymentIdentity} from "./deployment-identity.ts";
import {collectLiveVerification} from "./live-verification.ts";
import {operatorWorkingDirectory, resolveOperatorPath} from "./operator-paths.ts";

export interface ProductionVerifyConfig {
  repo_root?: string;
  curation_root?: string;
  worker_url: string;
  frontend_url: string;
  reviewed_commit_sha: string;
  book_id: string;
  shelf_label: string;
  representative_routes: string[];
  required_screenshot_routes: string[];
  asset_paths: string[];
  search_terms: string[];
  chat_prompt: string;
  screenshot_evidence_path: string;
  catalog_decisions_path?: string;
}

export async function runProductionVerification(config: ProductionVerifyConfig, dependencies: {
  fetcher?: typeof fetch;
  runGit?: (args: string[], cwd: string) => string;
  baseDirectory?: string;
} = {}) {
  const fetcher = dependencies.fetcher ?? fetch;
  const repoRoot = resolve(dependencies.baseDirectory ?? operatorWorkingDirectory(), config.repo_root ?? ".");
  const curationRoot = resolve(repoRoot, config.curation_root ?? "packages/frontend/src/data/curation");
  const curation = validateCuration(curationRoot);
  if (!curation.inventory) return {ok: false, stage: "curation-schema", problems: curation.problems};

  const catalogResponse = await fetcher(`${config.worker_url.replace(/\/+$/u, "")}/api/books`);
  if (!catalogResponse.ok) throw new Error(`live catalog request failed ${catalogResponse.status}`);
  const liveCatalog = await catalogResponse.json() as {books?: Array<{id?: unknown}>};
  const liveIds = (liveCatalog.books ?? []).map((book) => book.id).filter((id): id is string => typeof id === "string");
  const decisions = config.catalog_decisions_path
    ? JSON.parse(readFileSync(resolve(repoRoot, config.catalog_decisions_path), "utf8")) as LiveCatalogDecision[]
    : [];
  const parity = reconcileLiveCatalog(curation.inventory.catalogIds, liveIds, decisions);
  const identityObservation = await observeDeploymentIdentity({repoRoot, reviewedCommitSha: config.reviewed_commit_sha,
    workerUrl: config.worker_url, pagesUrl: config.frontend_url, fetcher,
    ...(dependencies.runGit ? {runGit: dependencies.runGit} : {})});
  const identity = verifyDeploymentIdentity(identityObservation);
  if (!parity.ok || !identity.ok) {
    return {ok: false, stage: "preflight", local_catalog_count: curation.inventory.catalogIds.length,
      live_catalog_count: liveIds.length, catalog_problems: parity.problems,
      identity: identityObservation, identity_problems: identity.problems};
  }

  const screenshots = JSON.parse(readFileSync(resolve(repoRoot, config.screenshot_evidence_path), "utf8")) as {
    screenshots?: Record<string, string>;
    ui_assertions?: {shelf_label_sha256?: string; search_term_sha256s?: string[]};
  };
  const live = await collectLiveVerification({workerUrl: config.worker_url, frontendUrl: config.frontend_url,
    bookId: config.book_id, shelfLabel: config.shelf_label, representativeRoutes: config.representative_routes,
    requiredScreenshotRoutes: config.required_screenshot_routes, screenshotSha256s: screenshots.screenshots ?? {},
    uiAssertions: {shelfLabelSha256: screenshots.ui_assertions?.shelf_label_sha256 ?? "",
      searchTermSha256s: screenshots.ui_assertions?.search_term_sha256s ?? []},
    assetPaths: config.asset_paths, searchTerms: config.search_terms, chatPrompt: config.chat_prompt, fetcher});
  return {ok: true, stage: "complete", local_catalog_count: curation.inventory.catalogIds.length,
    live_catalog_count: liveIds.length, curation_sha256: curation.inventory.aggregateSha256,
    identity: identityObservation, live_evidence: live};
}

export function loadProductionVerifyConfig(configPath: string, baseDirectory = operatorWorkingDirectory()): ProductionVerifyConfig {
  const absoluteConfigPath = resolve(baseDirectory, configPath);
  const config = JSON.parse(readFileSync(absoluteConfigPath, "utf8")) as ProductionVerifyConfig;
  return {...config, repo_root: resolve(baseDirectory, config.repo_root ?? ".")};
}

async function main(): Promise<void> {
  if (!process.env.INFINITY_NOTES_RELEASE_TOKEN) {
    throw new Error("verify:production requires INFINITY_NOTES_RELEASE_TOKEN in the environment");
  }
  const configPath = process.argv.slice(2).find((argument) => argument !== "--");
  if (!configPath) throw new Error("usage: production-verify <reviewed-config.json>");
  const invocationRoot = operatorWorkingDirectory();
  const config = loadProductionVerifyConfig(resolveOperatorPath(configPath), invocationRoot);
  const result = await runProductionVerification(config, {baseDirectory: invocationRoot});
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch((error) => {
    process.stderr.write(`production-verify: ${(error as Error).message}\n`);
    process.exitCode = 1;
  });
}
