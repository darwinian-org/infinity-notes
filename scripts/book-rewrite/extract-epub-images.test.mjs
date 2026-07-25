import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import JSZip from "jszip";

const CLI = new URL("./extract-epub-images.mjs", import.meta.url).pathname;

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

function gif(width = 11, height = 13) {
  const data = Buffer.alloc(10);
  data.write("GIF89a", 0, "ascii");
  data.writeUInt16LE(width, 6);
  data.writeUInt16LE(height, 8);
  return data;
}

async function fixture({
  members = {
    "OEBPS/Images/diagram.png": png(),
    "OEBPS/Images/photo.jpg": jpeg(),
    "OEBPS/Images/chart.gif": gif(),
    "OEBPS/Images/unreferenced-cover.png": png(20, 30),
  },
  sources = {
    "chapter-01.md": `---
epub_member: OEBPS/Text/chapter-01.xhtml
---
# Chapter 1

![Model and territory](../Images/diagram.png)

![Portrait][portrait]

[portrait]: ../Images/photo.jpg "A source portrait"

[This is an ordinary link, not an image](../Images/unreferenced-cover.png)

\`\`\`md
![An inert Markdown example](not-an-epub-member.png)
\`\`\`
`,
    "chapter-02.md": `---
epub_member: OEBPS/Text/chapter-02.xhtml
---
# Chapter 2

![A compact chart](../Images/chart.gif)
`,
  },
  zipOptions = {},
} = {}) {
  const root = mkdtempSync(join(tmpdir(), "epub-image-extract-"));
  const sourceRoot = join(root, "source");
  const epub = join(root, "book.epub");
  const privateRoot = join(root, "private-image-inventory");
  const output = join(privateRoot, "image-source-manifest.json");
  mkdirSync(sourceRoot, { recursive: true });
  for (const [path, content] of Object.entries(sources)) {
    const target = join(sourceRoot, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  const zip = new JSZip();
  for (const [member, value] of Object.entries(members)) {
    if (value && typeof value === "object" && !Buffer.isBuffer(value)) {
      zip.file(member, value.bytes, value.options);
    } else {
      zip.file(member, value);
    }
  }
  writeFileSync(epub, await zip.generateAsync({
    type: "nodebuffer",
    platform: "UNIX",
    ...zipOptions,
  }));
  return { root, sourceRoot, epub, privateRoot, output };
}

function run(f, extra = []) {
  return spawnSync(process.execPath, [
    CLI,
    "--epub", f.epub,
    "--source-root", f.sourceRoot,
    "--include", "**/*.md",
    "--private-root", f.privateRoot,
    "--output", f.output,
    ...extra,
  ], { encoding: "utf8" });
}

test("extracts only real referenced images with deterministic occurrence provenance", async () => {
  const f = await fixture();
  const firstRun = run(f);
  assert.equal(firstRun.status, 0, firstRun.stderr);

  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.equal(manifest.schema_version, 1);
  assert.equal(manifest.publishable, false);
  assert.equal(manifest.rights_status, "review-required");
  assert.equal(
    manifest.archive.sha256,
    createHash("sha256").update(readFileSync(f.epub)).digest("hex"),
  );
  assert.deepEqual(
    manifest.assets.map((asset) => asset.member),
    [
      "OEBPS/Images/chart.gif",
      "OEBPS/Images/diagram.png",
      "OEBPS/Images/photo.jpg",
    ],
  );
  assert.deepEqual(
    manifest.assets.map((asset) => [asset.mime, asset.width, asset.height]),
    [
      ["image/gif", 11, 13],
      ["image/png", 2, 3],
      ["image/jpeg", 5, 7],
    ],
  );
  assert.deepEqual(
    manifest.occurrences.map(({ source_file, line, ref, member }) => ({
      source_file,
      line,
      ref,
      member,
    })),
    [
      {
        source_file: "chapter-01.md",
        line: 6,
        ref: "../Images/diagram.png",
        member: "OEBPS/Images/diagram.png",
      },
      {
        source_file: "chapter-01.md",
        line: 8,
        ref: "../Images/photo.jpg",
        member: "OEBPS/Images/photo.jpg",
      },
      {
        source_file: "chapter-02.md",
        line: 6,
        ref: "../Images/chart.gif",
        member: "OEBPS/Images/chart.gif",
      },
    ],
  );
  for (const asset of manifest.assets) {
    assert.equal(asset.publishable, false);
    assert.equal(asset.rights_status, "review-required");
    assert.match(asset.path, /^files\/[a-f0-9]{16}-[a-z0-9][a-z0-9.-]*$/);
    assert.equal(existsSync(join(f.privateRoot, asset.path)), true);
  }
  assert.equal(
    manifest.assets.some((asset) => asset.member.includes("unreferenced-cover")),
    false,
  );

  const firstBytes = readFileSync(f.output);
  const firstFiles = readdirSync(join(f.privateRoot, "files")).sort();
  const secondRun = run(f);
  assert.equal(secondRun.status, 0, secondRun.stderr);
  assert.deepEqual(readFileSync(f.output), firstBytes);
  assert.deepEqual(readdirSync(join(f.privateRoot, "files")).sort(), firstFiles);
});

test("uses a unique NFC-normalized basename fallback without source member metadata", async () => {
  const f = await fixture({
    members: { "EPUB/Images/Café.png": png() },
    sources: {
      "chapter.md": "# Chapter\n\n![Unicode name](Images/Cafe\u0301.png)\n",
    },
  });
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.equal(manifest.assets[0].member, "EPUB/Images/Café.png");
  assert.equal(manifest.occurrences[0].resolution, "unique-basename");
});

test("locates a real image after identical inert markup in a code fence", async () => {
  const markup = "![Figure](image.png)";
  const f = await fixture({
    members: { "image.png": png() },
    sources: {
      "chapter.md": `# Chapter

\`\`\`md
${markup}
\`\`\`

${markup}
`,
    },
  });
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.equal(manifest.occurrence_count, 1);
  assert.equal(manifest.occurrences[0].line, 7);
});

test("replaces its dedicated private inventory without retaining stale extracted files", async () => {
  const f = await fixture({
    members: {
      "one.png": png(1, 1),
      "two.jpg": jpeg(2, 2),
    },
    sources: {
      "chapter.md": "# Chapter\n\n![One](one.png)\n\n![Two](two.jpg)\n",
    },
  });
  const first = run(f);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(readdirSync(join(f.privateRoot, "files")).length, 2);

  writeFileSync(
    join(f.sourceRoot, "chapter.md"),
    "# Chapter\n\n![One](one.png)\n",
  );
  const second = run(f);
  assert.equal(second.status, 0, second.stderr);
  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.equal(manifest.asset_count, 1);
  assert.deepEqual(
    readdirSync(join(f.privateRoot, "files")),
    [basename(manifest.assets[0].path)],
  );
});

test("fails closed on ambiguous basename fallback and a missing member", async () => {
  const ambiguous = await fixture({
    members: {
      "EPUB/Images/map.png": png(1, 1),
      "EPUB/Other/map.png": png(2, 2),
    },
    sources: { "chapter.md": "# Chapter\n\n![Map](map.png)\n" },
  });
  const ambiguousResult = run(ambiguous);
  assert.notEqual(ambiguousResult.status, 0);
  assert.match(ambiguousResult.stderr, /ambiguous.*map\.png/i);

  const missing = await fixture({
    members: { "EPUB/Images/other.png": png() },
    sources: { "chapter.md": "# Chapter\n\n![Missing](missing.png)\n" },
  });
  const missingResult = run(missing);
  assert.notEqual(missingResult.status, 0);
  assert.match(missingResult.stderr, /missing.*missing\.png/i);
});

test("rejects archive case collisions, traversal members, and symlinks", async () => {
  const collision = await fixture({
    members: {
      "EPUB/Images/Fig.png": png(1, 1),
      "EPUB/Images/fig.png": png(2, 2),
    },
    sources: { "chapter.md": "# Chapter\n\n![Figure](fig.png)\n" },
  });
  const collisionResult = run(collision);
  assert.notEqual(collisionResult.status, 0);
  assert.match(collisionResult.stderr, /case.*collision/i);

  const traversal = await fixture({
    members: { "../escape.png": png() },
    sources: { "chapter.md": "# Chapter\n\n![Escape](escape.png)\n" },
  });
  const traversalResult = run(traversal);
  assert.notEqual(traversalResult.status, 0);
  assert.match(traversalResult.stderr, /unsafe.*archive member|traversal/i);

  const linked = await fixture({
    members: {
      "EPUB/Images/link.png": {
        bytes: Buffer.from("../target.png"),
        options: { unixPermissions: 0o120777 },
      },
    },
    sources: { "chapter.md": "# Chapter\n\n![Link](link.png)\n" },
  });
  const linkedResult = run(linked);
  assert.notEqual(linkedResult.status, 0);
  assert.match(linkedResult.stderr, /symbolic link/i);
});

test("rejects unsafe, fragment, HTML, and malformed image references", async () => {
  for (const [source, expected] of [
    [
      `---
epub_member: chapter.xhtml
---
![Escape](../../../../image.png)
`,
      /unsafe image reference|traversal/i,
    ],
    ["![Fragment](chapter.xhtml#figure-1)\n", /fragment|html/i],
    ["<img src=\"image.png\" alt=\"HTML image\">\n", /html image/i],
    ["![Broken](image.png\n", /malformed image/i],
  ]) {
    const f = await fixture({
      members: { "image.png": png() },
      sources: { "chapter.md": source },
    });
    const result = run(f);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, expected);
  }
});

test("rejects unsupported referenced bytes and extension-signature mismatch", async () => {
  for (const [member, bytes, expected] of [
    ["EPUB/Images/words.png", Buffer.from("not an image"), /unsupported image format/i],
    ["EPUB/Images/wrong.jpg", png(), /does not match.*image\/png/i],
  ]) {
    const f = await fixture({
      members: { [member]: bytes },
      sources: { "chapter.md": `# Chapter\n\n![Bad](${member})\n` },
    });
    const result = run(f);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, expected);
  }
});

test("accepts a source manifest instead of root/include", async () => {
  const f = await fixture({
    members: { "image.png": png() },
    sources: { "nested/chapter.md": "# Chapter\n\n![Figure](image.png)\n" },
  });
  const sourceManifest = join(f.root, "source-manifest.json");
  writeFileSync(sourceManifest, JSON.stringify({
    source_root: f.sourceRoot,
    files: [{ path: "nested/chapter.md" }],
  }));
  const result = spawnSync(process.execPath, [
    CLI,
    "--epub", f.epub,
    "--source-manifest", sourceManifest,
    "--private-root", f.privateRoot,
    "--output", f.output,
  ], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.deepEqual(manifest.source, {
    mode: "manifest",
    file_count: 1,
  });
});

test("refuses publication status and any output rooted under assets", async () => {
  const f = await fixture({
    members: { "image.png": png() },
    sources: { "chapter.md": "# Chapter\n\n![Figure](image.png)\n" },
  });
  const publishable = run(f, ["--publishable", "true"]);
  assert.notEqual(publishable.status, 0);
  assert.match(publishable.stderr, /publishable.*false|refus/i);

  const assetsRoot = join(f.root, "book", "assets", "private");
  const assetsResult = run({
    ...f,
    privateRoot: assetsRoot,
    output: join(assetsRoot, "manifest.json"),
  });
  assert.notEqual(assetsResult.status, 0);
  assert.match(assetsResult.stderr, /assets.*not.*private|refus/i);
});
