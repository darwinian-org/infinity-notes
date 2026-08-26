import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const CLI = new URL("./image-manifest.mjs", import.meta.url).pathname;

function png(width = 2, height = 3) {
  const data = Buffer.alloc(24);
  Buffer.from("89504e470d0a1a0a", "hex").copy(data);
  data.writeUInt32BE(13, 8);
  data.write("IHDR", 12, "ascii");
  data.writeUInt32BE(width, 16);
  data.writeUInt32BE(height, 20);
  return data;
}

function jpeg(width = 5, height = 7) {
  return Buffer.from([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x11, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x00, 0x03, 0x11, 0x00,
    0xff, 0xd9,
  ]);
}

function webp() {
  return Buffer.from("52494646040000005745425056503820", "hex");
}

function avif() {
  return Buffer.from("00000018667479706176696600000000617669666d696631", "hex");
}

function fixture(files = {
  "chapter-02/map.jpg": jpeg(),
  "chapter-01/diagram.png": png(),
  "cover.webp": webp(),
  "photo.avif": avif(),
}) {
  const root = mkdtempSync(join(tmpdir(), "image-manifest-"));
  const assets = join(root, "assets");
  const metadataPath = join(root, "image-metadata.json");
  const output = join(root, "image-manifest.json");
  const metadata = { assets: {} };
  for (const [path, bytes] of Object.entries(files)) {
    const target = join(assets, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    metadata.assets[path] = {
      provenance: `Author-supplied provenance for ${path}`,
      rights: "Licensed for this Infinity Notes edition",
      publishable: true,
    };
  }
  writeFileSync(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`);
  return { root, assets, metadata, metadataPath, output };
}

function run(f) {
  return spawnSync(process.execPath, [
    CLI,
    "--root", f.assets,
    "--metadata", f.metadataPath,
    "--output", f.output,
  ], { encoding: "utf8" });
}

test("writes a deterministic magic-byte manifest with dimensions and verbatim rights metadata", () => {
  const f = fixture();
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);

  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.deepEqual(
    manifest.files.map((file) => file.path),
    ["chapter-01/diagram.png", "chapter-02/map.jpg", "cover.webp", "photo.avif"],
  );
  const diagram = manifest.files[0];
  assert.equal(diagram.mime, "image/png");
  assert.equal(diagram.width, 2);
  assert.equal(diagram.height, 3);
  assert.equal(diagram.bytes, png().length);
  assert.equal(diagram.sha256, createHash("sha256").update(png()).digest("hex"));
  assert.equal(
    diagram.provenance,
    f.metadata.assets["chapter-01/diagram.png"].provenance,
  );
  assert.equal(diagram.rights, f.metadata.assets["chapter-01/diagram.png"].rights);
  assert.equal(diagram.publishable, true);
  assert.equal(manifest.schema_version, 1);
  assert.match(manifest.aggregate_sha256, /^[a-f0-9]{64}$/);

  const first = readFileSync(f.output, "utf8");
  const secondResult = run(f);
  assert.equal(secondResult.status, 0, secondResult.stderr);
  assert.equal(readFileSync(f.output, "utf8"), first);
});

test("detects MIME from bytes and rejects an extension mismatch", () => {
  const f = fixture({ "wrong.jpg": png() });
  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /extension.*jpg.*image\/png/i);
});

test("rejects unsupported binaries and SVG instead of trusting extensions", () => {
  for (const [path, bytes, expected] of [
    ["unknown.bin", Buffer.from("not an image"), /unsupported image format/i],
    ["vector.svg", Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\"/>"), /svg.*not supported/i],
  ]) {
    const f = fixture({ [path]: bytes });
    const result = run(f);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, expected);
  }
});

test("requires explicit metadata for every asset and rejects unused metadata", () => {
  const missing = fixture();
  delete missing.metadata.assets["cover.webp"];
  writeFileSync(missing.metadataPath, JSON.stringify(missing.metadata));
  assert.notEqual(run(missing).status, 0);
  assert.match(run(missing).stderr, /cover\.webp.*metadata/i);

  const unused = fixture();
  unused.metadata.assets["missing.png"] = {
    provenance: "Not present",
    rights: "Not present",
  };
  writeFileSync(unused.metadataPath, JSON.stringify(unused.metadata));
  const result = run(unused);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /metadata.*missing\.png.*no matching asset/i);
});

test("rejects duplicate bytes and case-insensitive path collisions", () => {
  const duplicate = fixture({
    "one.png": png(),
    "two.png": png(),
  });
  assert.notEqual(run(duplicate).status, 0);
  assert.match(run(duplicate).stderr, /duplicate image content/i);

  const collision = fixture({ "Fig.png": png(1, 1) });
  collision.metadata.assets["fig.png"] = {
    provenance: "A path that collides on case-insensitive filesystems",
    rights: "Licensed",
  };
  writeFileSync(collision.metadataPath, JSON.stringify(collision.metadata));
  const result = run(collision);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /case-insensitive path collision/i);
});

test("rejects unsafe metadata paths and symlinks", () => {
  const traversal = fixture();
  traversal.metadata.assets["../escape.png"] = {
    provenance: "Unsafe",
    rights: "Unsafe",
  };
  writeFileSync(traversal.metadataPath, JSON.stringify(traversal.metadata));
  assert.notEqual(run(traversal).status, 0);
  assert.match(run(traversal).stderr, /unsafe metadata path/i);

  const linked = fixture();
  symlinkSync(join(linked.assets, "cover.webp"), join(linked.assets, "linked.webp"));
  linked.metadata.assets["linked.webp"] = {
    provenance: "Linked",
    rights: "Linked",
  };
  writeFileSync(linked.metadataPath, JSON.stringify(linked.metadata));
  const result = run(linked);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /symbolic link.*linked\.webp/i);
});

test("rejects blank provenance or rights instead of inventing them", () => {
  for (const field of ["provenance", "rights"]) {
    const f = fixture();
    f.metadata.assets["cover.webp"][field] = " ";
    writeFileSync(f.metadataPath, JSON.stringify(f.metadata));
    const result = run(f);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, new RegExp(`cover\\.webp.*${field}`, "i"));
  }
});

test("requires an explicit publication status and inventories private assets", () => {
  const missing = fixture();
  delete missing.metadata.assets["cover.webp"].publishable;
  writeFileSync(missing.metadataPath, JSON.stringify(missing.metadata));
  const missingResult = run(missing);
  assert.notEqual(missingResult.status, 0);
  assert.match(missingResult.stderr, /cover\.webp.*publishable.*boolean/i);

  const privateAsset = fixture();
  privateAsset.metadata.assets["cover.webp"].publishable = false;
  writeFileSync(privateAsset.metadataPath, JSON.stringify(privateAsset.metadata));
  const privateResult = run(privateAsset);
  assert.equal(privateResult.status, 0, privateResult.stderr);
  const manifest = JSON.parse(readFileSync(privateAsset.output, "utf8"));
  assert.equal(
    manifest.files.find((file) => file.path === "cover.webp").publishable,
    false,
  );
});
