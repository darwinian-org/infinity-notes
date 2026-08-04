import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  symlinkSync,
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

test("privately ranks OPF and cover-page images ahead of ordinary figures", async () => {
  const f = await fixture({
    members: {
      "META-INF/container.xml": `<?xml version="1.0"?>
<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>`,
      "OEBPS/content.opf": `<package><metadata><meta name="cover" content="cover-art"/></metadata>
<manifest>
  <item id="cover-art" href="Images/metadata-cover.jpg" media-type="image/jpeg"/>
  <item id="cover-page" href="Text/cover.xhtml" media-type="application/xhtml+xml"/>
</manifest>
<guide><reference type="cover" href="Text/cover.xhtml"/></guide></package>`,
      "OEBPS/Text/cover.xhtml": `<html><body><img src="../Images/page-cover.png" alt="Cover page"/></body></html>`,
      "OEBPS/Images/metadata-cover.jpg": jpeg(50, 80),
      "OEBPS/Images/page-cover.png": png(40, 60),
      "OEBPS/Images/diagram.png": png(),
    },
    sources: {
      "chapter.md": `---
epub_member: OEBPS/Text/chapter.xhtml
---
![Diagram](../Images/diagram.png)
`,
    },
  });

  const result = run(f);
  assert.equal(result.status, 0, result.stderr);

  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.deepEqual(
    manifest.assets.map(({ member, candidate_role, candidate_rank, candidate_evidence }) => ({
      member,
      candidate_role,
      ...(candidate_rank ? { candidate_rank } : {}),
      ...(candidate_evidence ? { candidate_evidence } : {}),
    })),
    [
      { member: "OEBPS/Images/diagram.png", candidate_role: "figure" },
      {
        member: "OEBPS/Images/metadata-cover.jpg",
        candidate_role: "cover",
        candidate_rank: 1,
        candidate_evidence: ["opf-meta-cover"],
      },
      {
        member: "OEBPS/Images/page-cover.png",
        candidate_role: "cover",
        candidate_rank: 2,
        candidate_evidence: ["cover-page-markup"],
      },
    ],
  );
  assert.deepEqual(manifest.cover_candidates, [
    {
      member: "OEBPS/Images/metadata-cover.jpg",
      rank: 1,
      evidence: ["opf-meta-cover"],
    },
    {
      member: "OEBPS/Images/page-cover.png",
      rank: 2,
      evidence: ["cover-page-markup"],
    },
  ]);
  for (const asset of manifest.assets) assert.equal(asset.publishable, false);
});

test("prefers an EPUB 3 cover-image manifest property deterministically", async () => {
  const f = await fixture({
    members: {
      "META-INF/container.xml": `<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>`,
      "book.opf": `<package><manifest>
<item id="cover" href="images/cover.png" properties="cover-image"/>
</manifest></package>`,
      "images/cover.png": png(30, 40),
      "images/diagram.png": png(),
    },
    sources: { "chapter.md": "![Diagram](images/diagram.png)\n" },
  });
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.deepEqual(manifest.cover_candidates, [{
    member: "images/cover.png",
    rank: 1,
    evidence: ["opf-cover-image-property"],
  }]);
  assert.equal(
    manifest.assets.find((asset) => asset.member === "images/cover.png").candidate_role,
    "cover",
  );
});

test("ignores cover-shaped XML text in comments, CDATA, processing instructions, and declarations", async () => {
  const f = await fixture({
    members: {
      "META-INF/container.xml": `<!DOCTYPE container [ <!ELEMENT rootfile ANY> ]>
<!-- <rootfile full-path="evil.opf"/> -->
<![CDATA[<rootfile full-path="evil.opf"/>]]>
<?cover <rootfile full-path="evil.opf"/>?>
<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>`,
      "book.opf": `<!DOCTYPE package [ <!ELEMENT item ANY> ]>
<!-- <meta name="cover" content="evil"/><reference type="cover" href="evil.xhtml"/> -->
<![CDATA[<meta name="cover" content="evil"/><reference type="cover" href="evil.xhtml"/>]]>
<?cover <meta name="cover" content="evil"/>?>
<package><manifest><item id="cover-page" href="cover.xhtml"/></manifest>
<guide><reference type="cover" href="cover.xhtml"/></guide></package>`,
      "cover.xhtml": `<!DOCTYPE html [ <!ELEMENT img ANY> ]>
<!-- <img src="evil.png"/> -->
<![CDATA[<img src="evil.png"/>]]>
<?cover <img src="evil.png"/>?>
<html><body><img src="real.png"/></body></html>`,
      "real.png": png(30, 40),
      "evil.png": png(90, 90),
      "evil.opf": `<package><manifest><item id="evil" href="evil.png" properties="cover-image"/></manifest></package>`,
    },
    sources: { "chapter.md": "# No Markdown figures\n" },
  });
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.equal(manifest.occurrence_count, 0);
  assert.deepEqual(manifest.cover_candidates, [{
    member: "real.png",
    rank: 1,
    evidence: ["cover-page-markup"],
  }]);
  assert.deepEqual(manifest.assets.map((asset) => asset.member), ["real.png"]);
});

test("creates a private cover-only inventory but rejects a book with neither covers nor figures", async () => {
  const coverOnly = await fixture({
    members: {
      "META-INF/container.xml": `<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>`,
      "book.opf": `<package><manifest><item id="cover" href="cover.png" properties="cover-image"/></manifest></package>`,
      "cover.png": png(30, 40),
    },
    sources: { "chapter.md": "# Cover-only source\n" },
  });
  const coverResult = run(coverOnly);
  assert.equal(coverResult.status, 0, coverResult.stderr);
  const coverManifest = JSON.parse(readFileSync(coverOnly.output, "utf8"));
  assert.equal(coverManifest.occurrence_count, 0);
  assert.equal(coverManifest.asset_count, 1);
  assert.equal(coverManifest.assets[0].candidate_role, "cover");
  assert.equal(coverManifest.assets[0].publishable, false);

  const empty = await fixture({
    members: { "unused.png": png() },
    sources: { "chapter.md": "# No images\n" },
  });
  const emptyResult = run(empty);
  assert.notEqual(emptyResult.status, 0);
  assert.match(emptyResult.stderr, /no Markdown image references.*cover candidates|no.*images.*cover/i);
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

test("ignores image-like markup in parser-recognized indented code", async () => {
  const f = await fixture({
    members: { "image.png": png() },
    sources: {
      "chapter.md": `# Chapter

    ![Inert example](not-real.png)

![Real figure](image.png)
`,
    },
  });
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.equal(manifest.occurrence_count, 1);
  assert.equal(manifest.occurrences[0].line, 5);
});

test("ignores image-like markup in nested blockquote and list code blocks", async () => {
  const f = await fixture({
    members: { "image.png": png() },
    sources: {
      "chapter.md": `# Chapter

>     ![Quoted indented example](not-real-one.png)

> \`\`\`md
> ![Quoted fenced example](not-real-two.png)
> \`\`\`

- Example

      ![List indented example](not-real-three.png)

- Another example

  \`\`\`md
  ![List fenced example](not-real-four.png)
  \`\`\`

![Real figure](image.png)
`,
    },
  });
  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.equal(manifest.occurrence_count, 1);
  assert.equal(manifest.occurrences[0].line, 19);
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

  const traversalDirectory = await fixture({
    members: {
      "../unsafe/": { bytes: Buffer.alloc(0), options: { dir: true } },
      "image.png": png(),
    },
    sources: { "chapter.md": "# Chapter\n\n![Figure](image.png)\n" },
  });
  const directoryResult = run(traversalDirectory);
  assert.notEqual(directoryResult.status, 0);
  assert.match(directoryResult.stderr, /unsafe.*archive member|traversal/i);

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

test("does not mistake exclamation-mark footnote citations for images", async () => {
  const f = await fixture({
    members: { "image.png": png() },
    sources: {
      "chapter.md": "# Chapter\n\n![Figure](image.png)\n\nThat is what I call it![13]\n",
    },
  });

  const result = run(f);
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(readFileSync(f.output, "utf8"));
  assert.equal(manifest.asset_count, 1);
  assert.equal(manifest.occurrence_count, 1);
});

test("still rejects a standalone numeric image alt without a target", async () => {
  const f = await fixture({
    members: { "image.png": png() },
    sources: {
      "chapter.md": "# Chapter\n\n![Figure](image.png)\n\n![13]\n",
    },
  });

  const result = run(f);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /malformed image syntax/i);
});

test("rejects prohibited references after URI decoding", async () => {
  for (const [encoded, member, expected] of [
    ["image.png%23figure", "image.png#figure", /fragment|html/i],
    ["image.png%3Fdownload", "image.png?download", /query|html/i],
    ["%68%74%74%70%3Aimage.png", "http:image.png", /external|scheme/i],
    ["chapter%2Exhtml", "chapter.xhtml", /html/i],
  ]) {
    const f = await fixture({
      members: { [member]: png() },
      sources: { "chapter.md": `# Chapter\n\n![Encoded](${encoded})\n` },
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

test("refuses unsafe reuse of the dedicated private root", async () => {
  const regularFileRoot = await fixture({
    members: { "image.png": png() },
    sources: { "chapter.md": "# Chapter\n\n![Figure](image.png)\n" },
  });
  writeFileSync(regularFileRoot.privateRoot, "not an inventory directory");
  const fileResult = run(regularFileRoot);
  assert.notEqual(fileResult.status, 0);
  assert.match(fileResult.stderr, /private root.*directory/i);

  const linkedRoot = await fixture({
    members: { "image.png": png() },
    sources: { "chapter.md": "# Chapter\n\n![Figure](image.png)\n" },
  });
  mkdirSync(join(linkedRoot.privateRoot, "files"), { recursive: true });
  writeFileSync(
    join(linkedRoot.privateRoot, ".infinity-notes-epub-image-inventory.json"),
    JSON.stringify({
      schema_version: 1,
      owner: "infinity-notes/extract-epub-images",
      publishable: false,
    }),
  );
  const external = join(linkedRoot.root, "external.png");
  writeFileSync(external, png());
  symlinkSync(external, join(linkedRoot.privateRoot, "files", "linked.png"));
  const linkedResult = run(linkedRoot);
  assert.notEqual(linkedResult.status, 0);
  assert.match(linkedResult.stderr, /symbolic link.*private/i);
  assert.deepEqual(readFileSync(external), png());

  const unownedRoot = await fixture({
    members: { "image.png": png() },
    sources: { "chapter.md": "# Chapter\n\n![Figure](image.png)\n" },
  });
  mkdirSync(unownedRoot.privateRoot, { recursive: true });
  const unrelated = join(unownedRoot.privateRoot, "unrelated-private-data.txt");
  writeFileSync(unrelated, "must be preserved");
  const unownedResult = run(unownedRoot);
  assert.notEqual(unownedResult.status, 0);
  assert.match(unownedResult.stderr, /ownership|unrecognized.*private root/i);
  assert.equal(readFileSync(unrelated, "utf8"), "must be preserved");

  const reservedOutput = await fixture({
    members: { "image.png": png() },
    sources: { "chapter.md": "# Chapter\n\n![Figure](image.png)\n" },
  });
  reservedOutput.output = join(reservedOutput.privateRoot, "files", "manifest.json");
  const reservedResult = run(reservedOutput);
  assert.notEqual(reservedResult.status, 0);
  assert.match(reservedResult.stderr, /output.*files|reserved/i);
});

test("rejects canonical assets aliases and overlap with immutable inputs", async () => {
  const aliased = await fixture({
    members: { "image.png": png() },
    sources: { "chapter.md": "# Chapter\n\n![Figure](image.png)\n" },
  });
  const publicRoot = join(aliased.root, "book", "assets", "private-target");
  mkdirSync(publicRoot, { recursive: true });
  const alias = join(aliased.root, "private-alias");
  symlinkSync(publicRoot, alias);
  aliased.privateRoot = join(alias, "inventory");
  aliased.output = join(aliased.privateRoot, "manifest.json");
  const aliasResult = run(aliased);
  assert.notEqual(aliasResult.status, 0);
  assert.match(aliasResult.stderr, /assets|symbolic.*ancestor/i);

  const epubOverlap = await fixture({
    members: { "image.png": png() },
    sources: { "chapter.md": "# Chapter\n\n![Figure](image.png)\n" },
  });
  mkdirSync(epubOverlap.privateRoot, { recursive: true });
  const nestedEpub = join(epubOverlap.privateRoot, "book.epub");
  renameSync(epubOverlap.epub, nestedEpub);
  epubOverlap.epub = nestedEpub;
  const epubResult = run(epubOverlap);
  assert.notEqual(epubResult.status, 0);
  assert.match(epubResult.stderr, /private root.*overlap.*epub|epub.*overlap/i);
  assert.equal(existsSync(nestedEpub), true);

  const sourceOverlap = await fixture({
    members: { "image.png": png() },
    sources: { "chapter.md": "# Chapter\n\n![Figure](image.png)\n" },
  });
  const nestedSource = join(sourceOverlap.privateRoot, "source");
  mkdirSync(sourceOverlap.privateRoot, { recursive: true });
  renameSync(sourceOverlap.sourceRoot, nestedSource);
  sourceOverlap.sourceRoot = nestedSource;
  const sourceResult = run(sourceOverlap);
  assert.notEqual(sourceResult.status, 0);
  assert.match(sourceResult.stderr, /private root.*overlap.*source|source.*overlap/i);
  assert.equal(existsSync(join(nestedSource, "chapter.md")), true);
});

test("reserves private control paths with portable collision rules", async () => {
  for (const relativeOutput of [
    "FILES/manifest.json",
    ".infinity-notes-epub-image-inventory.json",
  ]) {
    const f = await fixture({
      members: { "image.png": png() },
      sources: { "chapter.md": "# Chapter\n\n![Figure](image.png)\n" },
    });
    f.output = join(f.privateRoot, ...relativeOutput.split("/"));
    const result = run(f);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /reserved|ownership|files/i);
  }
});
