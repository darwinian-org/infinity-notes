// Strip bad wikilinks, concept_links, link_roles, and boundary neighbors that reference
// names not in the book's concept/thread inventory. Makes render pass by ensuring all
// [[...]] links resolve. Also converts [[slug|DisplayName]] to [[DisplayName]].
// Usage: node strip-bad-links.mjs <bookDir>
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const book = process.argv[2];
if (!book) {
  console.error("usage: node strip-bad-links.mjs <bookDir>");
  process.exit(1);
}

const sectionsDir = join(book, "book-build", "sections");
const files = readdirSync(sectionsDir).filter((f) => f.endsWith(".json"));

const allNames = new Set(["About"]);
for (const file of files) {
  const doc = JSON.parse(readFileSync(join(sectionsDir, file), "utf8"));
  for (const c of doc.concepts ?? []) allNames.add(c.name);
  for (const t of doc.threads ?? []) allNames.add(t.name);
}

let totalFixed = 0;
for (const file of files) {
  const path = join(sectionsDir, file);
  const doc = JSON.parse(readFileSync(path, "utf8"));
  let fileFixed = 0;

  for (const t of doc.threads ?? []) {
    for (const p of t.points ?? []) {
      if (Array.isArray(p.concept_links)) {
        const before = p.concept_links.length;
        p.concept_links = p.concept_links.filter((cl) => allNames.has(cl));
        fileFixed += before - p.concept_links.length;
      }
    }
    if (Array.isArray(t.link_roles)) {
      const before = t.link_roles.length;
      t.link_roles = t.link_roles.filter((lr) => !lr.target || allNames.has(lr.target));
      fileFixed += before - t.link_roles.length;
    }
  }
  for (const c of doc.concepts ?? []) {
    if (Array.isArray(c.boundaries)) {
      const before = c.boundaries.length;
      c.boundaries = c.boundaries.filter((b) => !b.neighbor || allNames.has(b.neighbor));
      fileFixed += before - c.boundaries.length;
    }
    // Ensure book_role has a wikilink
    if (c.book_role && !/\[\[/.test(c.book_role)) {
      const candidates = [...allNames].filter((n) => n !== c.name).sort((a, b) => b.length - a.length);
      for (const name of candidates) {
        if (c.book_role.includes(name)) {
          c.book_role = c.book_role.replace(name, `[[${name}]]`);
          fileFixed++;
          break;
        }
      }
      if (!/\[\[/.test(c.book_role)) {
        c.book_role = c.book_role.replace(c.name, `[[${c.name}]]`);
        fileFixed++;
      }
    }
  }

  let text = JSON.stringify(doc, null, 2);
  text = text.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (match, target, alias) => {
    const t = target.trim();
    if (allNames.has(t)) return match;
    fileFixed++;
    return alias ?? target;
  });

  if (text !== readFileSync(path, "utf8") || fileFixed > 0) {
    writeFileSync(path, text + "\n");
    console.log(`  ${file}: fixed ${fileFixed} bad references`);
    totalFixed += fileFixed;
  } else {
    console.log(`  ${file}: clean`);
  }
}
console.log(`TOTAL fixed: ${totalFixed}`);
