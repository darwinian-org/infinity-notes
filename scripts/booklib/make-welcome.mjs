// Prepare canonical Welcome and About generator inputs without writing public notes.
// Usage: node make-welcome.mjs <bookDir> [--release]
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {reviewPolicySha256, validateReviewPolicy} from "../../packages/review-contracts/src/index.mjs";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function record(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function meaningful(value) {
  return typeof value === "string" && Boolean(value.trim());
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!record(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}

function hashObject(value) {
  return createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");
}

function validateApprovedPaths(config, inventory, buildDirectory) {
  const paths = config.welcome?.reading_paths;
  if (!Array.isArray(paths) || paths.length < 7) {
    throw new Error("release mode requires at least 7 explicitly approved Welcome paths; generation from thread order is prohibited");
  }
  const threadByName = new Map((inventory.threads ?? []).map((thread) => [thread.name, thread]));
  const approvedClaims = new Set((inventory.threads ?? [])
    .filter((thread) => thread.approval_status === "approved")
    .map((thread) => thread.claim_id)
    .filter(meaningful));
  const pathIds = new Set();
  for (const path of paths) {
    if (!meaningful(path?.path_id) || pathIds.has(path.path_id)) {
      throw new Error("release Welcome paths require unique non-empty path_id values");
    }
    pathIds.add(path.path_id);
    if (path.status !== "approved") throw new Error(`Welcome path ${path.path_id} is not approved`);
    if (!meaningful(path.rationale)) throw new Error(`Welcome path ${path.path_id} requires a rationale`);
    if (!Array.isArray(path.representative_claim_ids) || path.representative_claim_ids.length === 0) {
      throw new Error(`Welcome path ${path.path_id} requires representative claim IDs`);
    }
    if (new Set(path.representative_claim_ids).size !== path.representative_claim_ids.length) {
      throw new Error(`Welcome path ${path.path_id} has duplicate representative claim IDs`);
    }
    for (const claimId of path.representative_claim_ids) {
      if (!approvedClaims.has(claimId)) {
        throw new Error(`Welcome path ${path.path_id} references unknown or unapproved claim ID ${claimId}`);
      }
    }
    if (!Array.isArray(path.items) || path.items.length === 0) {
      throw new Error(`Welcome path ${path.path_id} requires at least one item`);
    }
    for (const item of path.items) {
      const thread = threadByName.get(item?.thread);
      if (!thread || thread.approval_status !== "approved") {
        throw new Error(`Welcome path ${path.path_id} references invalid or unapproved thread ${item?.thread}`);
      }
      if (!meaningful(item.description)) throw new Error(`Welcome path ${path.path_id} item requires a description`);
    }
  }
  if (!paths.some((path) => path.items.some((item) => item.thread === config.root_thread))) {
    throw new Error("approved Welcome paths must include the configured root thread");
  }
  const fingerprint = hashObject(paths);
  if (config.welcome.paths_fingerprint !== fingerprint) {
    throw new Error("Welcome paths fingerprint mismatch");
  }
  const review = config.welcome.semantic_distinctness_review;
  if (
    review?.status !== "approved" || review.method !== "human_editorial_review" ||
    !meaningful(review.reviewer?.identity) || !meaningful(review.reviewer?.role) ||
    !meaningful(review.rationale) || !meaningful(review.reviewed_at) ||
    Number.isNaN(Date.parse(review.reviewed_at)) || Date.parse(review.reviewed_at) > Date.now() ||
    review.reviewed_paths_sha256 !== fingerprint
  ) {
    throw new Error("Welcome path semantic distinctness requires current signed human review bound to the exact paths fingerprint");
  }
  const profilePath = join(buildDirectory, "book-profile.json");
  if (existsSync(profilePath)) {
    const profile = readJson(profilePath);
    if (profile.schema_version === 2) {
      const policySha = profile.review_policy_sha256;
      const policyPath = typeof policySha === "string" && /^[a-f0-9]{64}$/u.test(policySha)
        ? join(buildDirectory, "reviews", "policies", `${policySha}.json`) : null;
      if (!policyPath || !existsSync(policyPath)) throw new Error("Welcome review requires the active accountable policy record");
      let policy;
      try {
        policy = validateReviewPolicy(readJson(policyPath));
      } catch {
        throw new Error("Welcome review requires a valid accountable policy record");
      }
      if (reviewPolicySha256(policy) !== policySha || policy.presentation_id !== config.meta?.id) {
        throw new Error("Welcome review policy identity does not match the book");
      }
      if (review.reviewer.identity !== policy.reviewer.identity || review.reviewer.role !== policy.reviewer.role) {
        throw new Error("Welcome path semantic distinctness reviewer must match the designated accountable human");
      }
    } else if (review.reviewer.identity === profile.editorial_approval?.reviewer?.identity) {
      throw new Error("Welcome path semantic distinctness reviewer must be independent from the lead editor");
    }
  }
}

export function makeWelcome(book, { release = false } = {}) {
  const bookDirectory = resolve(book);
  const buildDirectory = join(bookDirectory, "book-build");
  const configPath = join(buildDirectory, "book-config.json");
  const config = readJson(configPath);
  const inventory = readJson(join(buildDirectory, "inventory.clean.json"));
  const meta = config.meta;
  const authors = (meta.authors ?? []).join(", ");
  const root = inventory.threads.find((thread) =>
    thread.name === config.root_thread
  ) ?? inventory.threads.find((thread) => !thread.parent);
  if (!root) throw new Error("inventory has no root thread");
  const topThreads = inventory.threads.filter((thread) =>
    thread.parent === root.name
  );
  if (release) {
    validateApprovedPaths(config, inventory, buildDirectory);
  } else if (!config.welcome?.reading_paths?.length) {
    config.welcome = {
      summary: [
        meta.description,
        `These notes reorganize the book into ${inventory.concepts.length} concept notes defining its principles, mechanisms, and operating practices, and ${inventory.threads.length} argument threads reconstructing its reasoning.`,
      ].filter(Boolean),
      reading_paths: [root, ...topThreads].map((thread, index) => {
        const description = String(thread.claim ?? "").trim();
        if (!description) throw new Error(`thread "${thread.name}" has no reading-path claim`);
        return {
          label: index === 0 ? "Central thesis" : thread.name,
          items: [{ thread: thread.name, description }],
        };
      }),
    };
  }
  config.about = {
    source_citation: config.about?.source_citation ??
      `*${meta.title}* by ${authors}.`,
    method: config.about?.method ??
      "Mapped in two passes from a frozen source. Concepts define principles, mechanisms, and operating practices; threads reconstruct the source's claims and reasoning.",
  };
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
  return { concepts: inventory.concepts.length, threads: inventory.threads.length };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const [book, ...extra] = argv;
    const release = extra.includes("--release");
    if (!book || extra.some((value) => value !== "--release") || extra.filter((value) => value === "--release").length > 1) {
      throw new Error("usage: node make-welcome.mjs <bookDir> [--release]");
    }
    const result = makeWelcome(book, { release });
    console.log(
      `Prepared canonical Welcome and About inputs for ${result.concepts} concepts and ${result.threads} threads.`,
    );
  } catch (error) {
    console.error(`make-welcome: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
