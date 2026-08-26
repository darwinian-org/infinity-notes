import { createHash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  expectedMimeForPath,
  inspectImage,
  isSafeAssetPath,
} from "./image-utils.mjs";

function parseArgs(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key?.startsWith("--") || !value || value.startsWith("--")) {
      throw new Error(`invalid option near "${key ?? ""}"`);
    }
    options[key.slice(2)] = value;
    index += 1;
  }
  for (const required of ["root", "metadata", "output"]) {
    if (!options[required]) throw new Error(`missing required option --${required}`);
  }
  return options;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function walk(root, current = root) {
  const paths = [];
  for (const entry of readdirSync(current, { withFileTypes: true })) {
    if (entry.name === ".gitkeep") continue;
    const absolute = join(current, entry.name);
    const path = relative(root, absolute).split(sep).join("/");
    const stat = lstatSync(absolute);
    if (stat.isSymbolicLink()) {
      throw new Error(`symbolic link is not allowed: ${path}`);
    }
    if (stat.isDirectory()) paths.push(...walk(root, absolute));
    else if (stat.isFile()) paths.push(path);
  }
  return paths;
}

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function buildImageManifest({ root, metadataPath }) {
  const assetRoot = resolve(root);
  const metadata = JSON.parse(readFileSync(resolve(metadataPath), "utf8"));
  if (!metadata.assets || typeof metadata.assets !== "object" || Array.isArray(metadata.assets)) {
    throw new Error("metadata must contain an assets object");
  }
  const metadataCasePaths = new Map();
  for (const path of Object.keys(metadata.assets)) {
    if (!isSafeAssetPath(path)) throw new Error(`unsafe metadata path: ${path}`);
    const folded = path.toLocaleLowerCase("en-US");
    if (metadataCasePaths.has(folded)) {
      throw new Error(
        `case-insensitive path collision: "${metadataCasePaths.get(folded)}" and "${path}"`,
      );
    }
    metadataCasePaths.set(folded, path);
  }

  const paths = walk(assetRoot).sort((left, right) =>
    left < right ? -1 : left > right ? 1 : 0
  );
  if (paths.length === 0) throw new Error(`no image assets found in ${assetRoot}`);
  const actual = new Set(paths);
  for (const path of Object.keys(metadata.assets)) {
    if (!actual.has(path)) {
      throw new Error(`metadata path "${path}" has no matching asset`);
    }
  }

  const casePaths = new Map();
  const contentPaths = new Map();
  const files = paths.map((path) => {
    if (!isSafeAssetPath(path)) throw new Error(`unsafe asset path: ${path}`);
    const folded = path.toLocaleLowerCase("en-US");
    if (casePaths.has(folded)) {
      throw new Error(
        `case-insensitive path collision: "${casePaths.get(folded)}" and "${path}"`,
      );
    }
    casePaths.set(folded, path);

    const fields = metadata.assets[path];
    if (!fields || typeof fields !== "object") {
      throw new Error(`${path}: missing metadata`);
    }
    for (const field of ["provenance", "rights"]) {
      if (!nonEmpty(fields[field])) throw new Error(`${path}: missing ${field} metadata`);
    }
    if (typeof fields.publishable !== "boolean") {
      throw new Error(`${path}: publishable must be an explicit boolean`);
    }

    const bytes = readFileSync(join(assetRoot, path));
    const inspected = inspectImage(bytes);
    if (inspected.unsupported) throw new Error(`${path}: ${inspected.unsupported}`);
    const expected = expectedMimeForPath(path);
    if (!expected) {
      throw new Error(`${path}: extension is unsupported for ${inspected.mime}`);
    }
    if (expected !== inspected.mime) {
      throw new Error(
        `${path}: extension "${path.split(".").pop()}" does not match detected ${inspected.mime}`,
      );
    }
    const hash = sha256(bytes);
    if (contentPaths.has(hash)) {
      throw new Error(
        `duplicate image content: "${contentPaths.get(hash)}" and "${path}"`,
      );
    }
    contentPaths.set(hash, path);
    return {
      path,
      sha256: hash,
      bytes: bytes.length,
      mime: inspected.mime,
      ...(inspected.width ? { width: inspected.width } : {}),
      ...(inspected.height ? { height: inspected.height } : {}),
      provenance: fields.provenance,
      rights: fields.rights,
      publishable: fields.publishable,
    };
  });

  const aggregate = files
    .map((file) =>
      `${file.path}\0${file.sha256}\0${file.provenance}\0${file.rights}\0${file.publishable}\n`
    )
    .join("");
  return {
    schema_version: 1,
    asset_root: assetRoot,
    aggregate_sha256: sha256(aggregate),
    file_count: files.length,
    total_bytes: files.reduce((sum, file) => sum + file.bytes, 0),
    files,
  };
}

export function main(argv = process.argv.slice(2)) {
  try {
    const options = parseArgs(argv);
    const manifest = buildImageManifest({
      root: options.root,
      metadataPath: options.metadata,
    });
    const output = resolve(options.output);
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`Inventoried ${manifest.file_count} image asset(s).`);
  } catch (error) {
    console.error(`image-manifest: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
