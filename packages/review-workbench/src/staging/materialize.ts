import {cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync} from "node:fs";
import {dirname, join, relative, resolve} from "node:path";
import type {PublicPreviewSnapshot} from "./snapshot-contract.ts";

function inspectTree(root: string): string[] {
  const files: string[] = [];
  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, {withFileTypes: true})
      .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      const path = join(directory, entry.name);
      const stats = lstatSync(path);
      const local = relative(root, path);
      if (stats.isSymbolicLink()) throw new Error(`preview frontend build contains a symlink: ${local}`);
      if (stats.isDirectory()) walk(path);
      else if (stats.isFile()) files.push(local);
      else throw new Error(`preview frontend build contains an unsupported file type: ${local}`);
    }
  };
  walk(root);
  return files;
}

function bindSameOriginPreviewApi(html: string): string {
  const head = /<head(?:\s[^>]*)?>/iu.exec(html);
  if (!head || head.index === undefined) throw new Error("preview frontend index is missing a head element");
  const offset = head.index + head[0].length;
  const binding = '\n    <script>globalThis.__INFINITY_NOTES_API_BASE__ = "/api";</script>';
  return `${html.slice(0, offset)}${binding}${html.slice(offset)}`;
}

export function materializePreviewBundle({snapshot, frontendDist, outputRoot}: {
  snapshot: PublicPreviewSnapshot;
  frontendDist: string;
  outputRoot: string;
}): {output_root: string; file_count: number} {
  const frontend = resolve(frontendDist), output = resolve(outputRoot);
  if (!existsSync(frontend) || !lstatSync(frontend).isDirectory()) throw new Error("frontend preview build is missing");
  if (existsSync(output)) throw new Error("preview bundle output already exists");
  const files = inspectTree(frontend);
  const staging = `${output}.staging-${process.pid}`;
  if (existsSync(staging)) throw new Error("preview bundle staging path already exists");
  try {
    cpSync(frontend, staging, {recursive: true, dereference: false, errorOnExist: true});
    const indexPath = join(staging, "index.html");
    writeFileSync(indexPath, bindSameOriginPreviewApi(readFileSync(indexPath, "utf8")));
    const snapshotPath = join(staging, "__review", "snapshot.json");
    mkdirSync(dirname(snapshotPath), {recursive: true});
    writeFileSync(snapshotPath, `${JSON.stringify(snapshot)}\n`, {mode: 0o600});
    renameSync(staging, output);
    return {output_root: output, file_count: files.length + 1};
  } catch (error) {
    rmSync(staging, {recursive: true, force: true});
    throw error;
  }
}
