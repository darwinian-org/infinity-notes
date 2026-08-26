// Direct EPUB cover extractor. Reads an EPUB, locates the cover image via OPF
// metadata (meta name=cover, item properties=cover-image, or cover-named member),
// and writes it to <assetsDir>/cover.<ext> with extension matching the detected
// mime. Prints a JSON record {member, sha256, mime, bytes, width, height, dest}
// to stdout. Exits non-zero if no usable cover is found.
//
// This bypasses the full source-reference validation in extract-epub-images.mjs,
// which aborts on ../traversal, SVG, and HTML img syntax in unrelated source units.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import JSZip from "jszip";
import { expectedMimeForPath, inspectImage } from "../book-rewrite/image-utils.mjs";

const EXT_BY_MIME = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/avif": ".avif",
};

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (!k?.startsWith("--") || !v || v.startsWith("--")) {
      throw new Error(`invalid option near "${k ?? ""}"`);
    }
    out[k.slice(2)] = v;
    i++;
  }
  for (const req of ["epub", "assets-dir"]) {
    if (!out[req]) throw new Error(`missing required option --${req}`);
  }
  out.assetsDir = out["assets-dir"];
  return out;
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i"));
  return m ? m[1] : null;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const { Buffer } = await import("node:buffer");
  const epubBuf = await import("node:fs/promises").then((fs) => fs.readFile(options.epub));
  const zip = await JSZip.loadAsync(epubBuf);

  // 1. Locate OPF rootfile via container.xml
  const containerFile = zip.file("META-INF/container.xml");
  if (!containerFile) throw new Error("META-INF/container.xml not found in EPUB");
  const container = await containerFile.async("string");
  const rootfileMatch = container.match(/<rootfile\b[^>]*>/i);
  if (!rootfileMatch) throw new Error("no <rootfile> in container.xml");
  const opfPath = attr(rootfileMatch[0], "full-path");
  if (!opfPath) throw new Error("rootfile has no full-path");
  const opfDir = posix.dirname(opfPath);

  const opfFile = zip.file(opfPath) || zip.file(opfPath.replace(/^\//, ""));
  if (!opfFile) throw new Error(`OPF not found in archive: ${opfPath}`);
  const opf = await opfFile.async("string");

  // 2. Collect manifest items (id, href, media-type, properties)
  const items = [];
  for (const m of opf.matchAll(/<item\b[^>]*>/gi)) {
    const tag = m[0];
    const id = attr(tag, "id");
    const href = attr(tag, "href");
    const mediaType = attr(tag, "media-type");
    const properties = attr(tag, "properties") || "";
    if (id && href) items.push({ id, href, mediaType, properties });
  }

  const resolveMember = (href) => posix.normalize(posix.join(opfDir === "." ? "" : opfDir, href));

  const candidates = [];
  const pushItem = (item, reason) => {
    const member = resolveMember(decodeURIComponent(item.href));
    candidates.push({ member, reason });
  };

  // (a) <meta name="cover" content="ID"/>
  const metaCover = opf.match(/<meta\b[^>]*\bname\s*=\s*"cover"[^>]*>/i);
  if (metaCover) {
    const contentId = attr(metaCover[0], "content");
    const it = items.find((x) => x.id === contentId);
    if (it) pushItem(it, `opf meta name=cover -> ${contentId}`);
  }
  // (b) item properties contains cover-image
  for (const it of items) {
    if (it.properties.split(/\s+/).includes("cover-image")) pushItem(it, "opf properties=cover-image");
  }
  // (c) item id exactly "cover" (case-insensitive)
  for (const it of items) {
    if (it.id && it.id.toLowerCase() === "cover") pushItem(it, "opf id=cover");
  }
  // (d) item href basename contains "cover"
  for (const it of items) {
    if (/cover/i.test(it.href)) pushItem(it, `opf href contains cover: ${it.href}`);
  }
  // (e) any image archive member with "cover" in path (NFC + NFD forms)
  const imageMembers = [];
  for (const name of Object.keys(zip.files)) {
    const f = zip.files[name];
    if (f.dir) continue;
    if (/\.(jpe?g|png|gif|webp|avif)$/i.test(name)) imageMembers.push(name);
  }
  for (const name of imageMembers) {
    if (/cover/i.test(name)) candidates.push({ member: name, reason: `archive member name contains cover: ${name}` });
  }

  // Dedupe by member, preserving priority order
  const seen = new Set();
  const ordered = candidates.filter((c) => (seen.has(c.member) ? false : (seen.add(c.member), true)));

  // 3. Try each candidate; pick first decodable non-SVG image
  let chosen = null;
  let chosenBytes = null;
  let chosenInfo = null;
  const tried = [];
  for (const c of ordered) {
    let file = zip.file(c.member);
    if (!file) {
      // try NFC normalized
      const alt = Object.keys(zip.files).find((n) => n.normalize("NFC") === c.member.normalize("NFC"));
      if (alt) file = zip.file(alt);
    }
    if (!file) { tried.push(`${c.member}: not in archive`); continue; }
    const bytes = Buffer.from(await file.async("arraybuffer"));
    const info = inspectImage(bytes);
    if (info.unsupported) { tried.push(`${c.member}: ${info.unsupported}`); continue; }
    if (!info.mime) { tried.push(`${c.member}: undetectable mime`); continue; }
    chosen = c;
    chosenBytes = bytes;
    chosenInfo = info;
    break;
  }

  if (!chosen) {
    process.stderr.write(`No usable cover found. Tried:\n${tried.map((t) => `  ${t}`).join("\n") || "  (no candidates)"}\n`);
    process.exit(1);
  }

  const ext = EXT_BY_MIME[chosenInfo.mime] || ".jpg";
  const destName = `cover${ext}`;
  mkdirSync(options.assetsDir, { recursive: true });
  const dest = join(options.assetsDir, destName);
  writeFileSync(dest, chosenBytes);

  const sha256 = createHash("sha256").update(chosenBytes).digest("hex");
  const record = {
    member: chosen.member,
    reason: chosen.reason,
    sha256,
    mime: chosenInfo.mime,
    bytes: chosenBytes.length,
    width: chosenInfo.width ?? null,
    height: chosenInfo.height ?? null,
    dest,
    destName,
  };
  process.stdout.write(JSON.stringify(record));
}

main().catch((err) => {
  process.stderr.write(`extract-epub-cover: ${err.message}\n`);
  process.exit(1);
});
