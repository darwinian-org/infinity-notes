// Generate frontend enrichment entries for all books needing deployment.
// Reads book-config.json for each book and produces enrichment code.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = "/Users/pureicis/dev/infinity-notes";

// Books to generate enrichment for
const needDeploy = readFileSync("/tmp/need-deploy.txt", "utf8")
  .trim().split("\n").filter(Boolean);

// Cluster assignment by keyword matching
function assignCluster(title, desc) {
  const t = (title + " " + desc).toLowerCase();
  if (/ai|artificial intelligence|machine learning|algorithm|superagency|technology|startup|venture|entrepreneur|future/.test(t)) return "future-building";
  if (/war|military|strateg|power|political|state|empire|sovereign|geopolitic/.test(t)) return "structures-power";
  if (/histor|civilization|century|ancient|revolution|dynasty/.test(t)) return "history";
  if (/market|econom|trade|finance|monetary|debt|money|bank|invest/.test(t)) return "coordination";
  if (/science|physics|quantum|biolog|consciousness|reality|infinity|knowledge|epistem/.test(t)) return "reality";
  if (/media|communicat|understand|languag|inform/.test(t)) return "understand-communicate";
  // Default
  if (/decision|risk|cognitive|poker|forecast|think|brain|sleep|task/.test(t)) return "decisions";
  if (/skill|mastery|manag|organiz|leader|team|habit/.test(t)) return "decisions";
  return "decisions";
}

function makeEssence(title, desc) {
  // Use first sentence of description
  const first = desc.match(/^[^.!?]+[.!?]/)?.[0] || desc.slice(0, 150);
  return first.trim().replace(/^a\s+/i, "").charAt(0).toUpperCase() +
    first.trim().replace(/^a\s+/i, "").slice(1);
}

function makeSynthesis(desc) {
  // Use the full description, trimmed
  return desc.trim();
}

// Known published catalog IDs for kindred assignment
const existingIds = [
  "a-world-appears", "americana", "capital-and-ideology", "capital", "homo-deus",
  "market-design", "mastra-guidebook", "measure-what-matters", "narrative-and-numbers",
  "nexus", "sapiens", "surfaces-and-essences", "age-of-thinking-en", "the-book-of-elon",
  "fabric-of-reality", "great-mental-models", "the-infinity-machine", "square-and-tower",
  "ways-of-seeing", "godel-escher-bach", "house-of-rothschild", "mystery-of-capital",
  "hegels-world-revolutions", "power-of-creative-destruction", "gifts-of-athena",
  "technological-republic", "addiction-by-design", "on-the-edge", "the-sages", "power-law",
  "shape", "uncountable", "thinking-in-bets", "the-information",
  "complete-conversations-with-god", "getting-more", "this-is-strategy", "founding-sales",
  "what-is-power", "genesis-ai-hope-and-the-human-spirit", "how-to-win-friends-and-influence-people",
  "poor-charlies-almanack", "from-tulips-to-bitcoins", "power-and-progress",
  "debt-the-first-5000-years", "the-pleistocene-social-contract", "high-growth-handbook",
  "we-who-wrestle-with-god", "noise", "trump-the-art-of-the-deal", "story",
  "the-rockefellers", "the-land-trap", "the-order-of-time", "basic-writings-of-john-stuart-mill",
  "two-paths-to-prosperity", "sparks-of-genius", "from-signal-to-symbol", "hooked",
  "bayesians-versus-frequentists", "age-of-thinking-ko", "age-of-thinking", "thinking-in-systems",
  "the-contrarian", "structures", "the-end-of-the-free-market", "the-future-of-money",
  "the-art-of-thinking-clearly", "the-man-who-solved-the-market", "big-debt-crises",
  "analysing-and-interpreting-the-yield-curve",
];

const entries = [];
for (const book of needDeploy) {
  const cfg = JSON.parse(readFileSync(join(ROOT, "examples", book, "book-build/book-config.json"), "utf8"));
  const title = cfg.meta?.title || book;
  const desc = cfg.meta?.description || "";
  const cluster = assignCluster(title, desc);
  const essence = makeEssence(title, desc);
  const synthesis = makeSynthesis(desc);
  // Pick 2 kindred from existing catalog in same cluster (simplified: just pick 2 random)
  const kindred = existingIds
    .filter(id => id !== book)
    .sort(() => Math.random() - 0.5)
    .slice(0, 4);

  entries.push({ id: book, title, cluster, essence, synthesis, year: "", kindred });
}

// Output as TypeScript enrichment entries
let output = "";
for (const e of entries) {
  const key = /^[a-z]/.test(e.id) ? `'${e.id}'` : `'${e.id}'`;
  output += `  ${key}: {
    cluster: '${e.cluster}',
    essence: '${e.essence.replace(/'/g, "\\'")}',
    synthesis: '${e.synthesis.replace(/'/g, "\\'").slice(0, 400)}',
    year: '${e.year}',
    kindred: [${e.kindred.map(k => `'${k}'`).join(", ")}],
  },\n`;
}

writeFileSync("/tmp/generated-enrichment.ts", output);
console.log(`Generated ${entries.length} enrichment entries`);
console.log("Written to /tmp/generated-enrichment.ts");
