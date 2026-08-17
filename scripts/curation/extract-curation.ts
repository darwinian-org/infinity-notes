// One-shot curation extraction: moves the tracked editorial curation data
// from the monolithic book-enrichment.ts into deterministic per-book and
// aggregate JSON records without changing any value.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CLUSTERS,
  EDITORIAL_ROTATION,
  ENRICHMENT,
  PRESENTATION_GROUPS,
  PUBLISHED_CATALOG_IDS,
} from "../../packages/frontend/src/data/book-enrichment.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(here, "../../packages/frontend/src/data/curation");
mkdirSync(join(root, "books"), {recursive: true});

const safe = (id: string) => id.replace(/[^\w.-]/g, "-");
for (const [id, entry] of Object.entries(ENRICHMENT)) {
  writeFileSync(join(root, "books", `${safe(id)}.json`), `${JSON.stringify({
    schema_version: 1,
    id,
    ...entry,
  }, null, 2)}\n`);
}

writeFileSync(join(root, "shelves.json"), `${JSON.stringify({
  schema_version: 1,
  clusters: CLUSTERS,
  editorial_rotation: EDITORIAL_ROTATION,
}, null, 2)}\n`);

writeFileSync(join(root, "presentations.json"), `${JSON.stringify({
  schema_version: 1,
  groups: PRESENTATION_GROUPS,
}, null, 2)}\n`);

writeFileSync(join(root, "published-catalog.json"), `${JSON.stringify({
  schema_version: 1,
  catalog_ids: PUBLISHED_CATALOG_IDS,
}, null, 2)}\n`);

console.log(`extracted ${Object.keys(ENRICHMENT).length} book records`);
