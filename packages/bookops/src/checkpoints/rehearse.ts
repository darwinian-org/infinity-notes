import {createHash} from "node:crypto";
import {cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync} from "node:fs";
import {dirname, join, relative, resolve} from "node:path";
import {canonicalJson, sha256Hex} from "../evidence/fingerprint.ts";
import {verifyCheckpoint} from "./checkpoints.ts";

export interface CheckpointRehearsalPlan {
  schema_version: 1;
  kind: "checkpoint/rehearsal-plan";
  checkpoint_id: string;
  checkpoint_manifest_sha256: string;
  target_root: string;
  selected_paths: string[];
  expected_inventory_sha256: string;
}

function treeInventorySha256(root: string): string {
  const hash = createHash("sha256");
  const walk = (directory: string): void => {
    for (const name of readdirSync(directory).sort()) {
      const absolute = join(directory, name);
      const path = relative(root, absolute).split("\\").join("/");
      const stats = lstatSync(absolute);
      hash.update(path); hash.update("\0");
      if (stats.isDirectory()) walk(absolute);
      else if (stats.isFile()) hash.update(sha256Hex(readFileSync(absolute)));
      else throw new Error(`checkpoint rehearsal found unsupported filesystem entry: ${path}`);
      hash.update("\0");
    }
  };
  walk(root);
  return hash.digest("hex");
}

export function planCheckpointRehearsal({checkpointDirectory, targetRoot}: {
  checkpointDirectory: string; targetRoot: string;
}): CheckpointRehearsalPlan {
  const directory = resolve(checkpointDirectory);
  const target = resolve(targetRoot);
  const verified = verifyCheckpoint(directory);
  if (verified.problems.length > 0 || !verified.manifest?.restorable) {
    throw new Error(`checkpoint is not verified and restorable: ${verified.problems[0]?.detail ?? "identity-only"}`);
  }
  const filesRoot = join(directory, "files");
  return {schema_version: 1, kind: "checkpoint/rehearsal-plan",
    checkpoint_id: verified.manifest.checkpoint_id,
    checkpoint_manifest_sha256: sha256Hex(canonicalJson(verified.manifest)), target_root: target,
    selected_paths: verified.manifest.entries.filter((entry) => entry.representation === "copy")
      .map((entry) => entry.path).sort(),
    expected_inventory_sha256: treeInventorySha256(filesRoot)};
}

export function applyCheckpointRehearsal(input: {
  checkpointDirectory: string;
  targetRoot: string;
  plan: CheckpointRehearsalPlan;
}): {status: "rehearsed"; checkpoint_id: string; target_inventory_sha256: string; restored_paths: string[]} {
  const target = resolve(input.targetRoot);
  if (existsSync(target)) throw new Error("checkpoint rehearsal target must be absent");
  const current = planCheckpointRehearsal({checkpointDirectory: input.checkpointDirectory, targetRoot: target});
  if (canonicalJson(current) !== canonicalJson(input.plan)) throw new Error("checkpoint rehearsal plan drift");
  try {
    mkdirSync(target, {recursive: false, mode: 0o700});
    for (const path of current.selected_paths) {
      const source = join(resolve(input.checkpointDirectory), "files", path);
      const destination = join(target, path);
      mkdirSync(dirname(destination), {recursive: true, mode: 0o700});
      cpSync(source, destination, {recursive: lstatSync(source).isDirectory()});
    }
    const targetInventory = treeInventorySha256(target);
    if (targetInventory !== current.expected_inventory_sha256) {
      throw new Error("checkpoint rehearsal target inventory mismatch");
    }
    return {status: "rehearsed", checkpoint_id: current.checkpoint_id,
      target_inventory_sha256: targetInventory, restored_paths: current.selected_paths};
  } catch (error) {
    rmSync(target, {recursive: true, force: true});
    throw error;
  }
}
