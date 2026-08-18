import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { notesInventoryHash } from "../booklib/validate-ledgers.mjs";

const EM_DASH_ATTRIBUTION = /^—\s+/;
const PROVENANCE_IN_QUOTE = /(?:\bsource\s+file\b|\b(?:file|source)[-_ ][\w.-]+\.md\b|\b(?:byte\s+offset|local\s+anchor|quote_sha256|sha256|locator)\b|\boriginal-language evidence\b)/i;
const SENTENCE_END = /[.!?…][”’"')\]]*(?:\[\d+\]\([^)]*\))*$/u;
const HANGUL = /[\uac00-\ud7af]/u;
const FORMULA = /[=+*/^]|\b[a-z]\s*[=<>]/i;

function walkMarkdown(directory) {
  if (!existsSync(directory)) return [];
  const results = [];
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(a.name))) {
    const file = path.join(directory, entry.name);
    // notes/source/ holds raw source-extraction markdown, not editorial
    // output; its quotes are source material and are excluded from the
    // reader-facing quotation audit.
    if (entry.isDirectory() && entry.name === "source") continue;
    if (entry.isDirectory()) results.push(...walkMarkdown(file));
    else if (entry.isFile() && entry.name.endsWith(".md")) results.push(file);
  }
  return results;
}

function walkJson(directory) {
  if (!existsSync(directory)) return [];
  const results = [];
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) results.push(...walkJson(file));
    else if (entry.isFile() && entry.name.endsWith(".json")) results.push(file);
  }
  return results;
}

function normalize(value) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wordCount(value) {
  return (value.match(/\b[a-z]+(?:['’-][a-z]+)?\b/gi) ?? []).length;
}

function stripEpubFootnoteLinks(value) {
  return value.replace(/\[\d+\]\([^)]*\)/gu, "");
}

function readerQuote(value) {
  return value.replace(/\s+\*\(English translation\)\*\s*$/iu, "").trim();
}

function containsSetup(sentence, setup) {
  const normalizedSentence = normalize(sentence);
  const normalizedSetup = normalize(setup);
  if (!normalizedSentence || !normalizedSetup) return false;
  return normalizedSentence === normalizedSetup || normalizedSentence.includes(normalizedSetup) || normalizedSetup.includes(normalizedSentence);
}

function quoteBlocks(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks = [];

  for (let index = 0; index < lines.length;) {
    const match = lines[index].match(/^(\s*)>\s?(.*)$/u);
    if (!match) {
      index += 1;
      continue;
    }

    const indentation = match[1];
    const start = index;
    const quoteLines = [];
    while (index < lines.length) {
      const quoteMatch = lines[index].match(/^(\s*)>\s?(.*)$/u);
      if (!quoteMatch || quoteMatch[1] !== indentation) break;
      quoteLines.push(quoteMatch[2]);
      index += 1;
    }

    const paragraphs = [];
    let paragraph = [];
    for (const quoteLine of quoteLines) {
      if (!quoteLine.trim()) {
        if (paragraph.length) paragraphs.push(paragraph.join(" ").trim());
        paragraph = [];
      } else {
        paragraph.push(quoteLine.trim());
      }
    }
    if (paragraph.length) paragraphs.push(paragraph.join(" ").trim());
    blocks.push({ line: start + 1, paragraphs, precedingLines: lines.slice(0, start) });
  }

  return blocks;
}

function loadLedger(bookDir, addIssue) {
  const ledgerPath = path.join(bookDir, "book-build", "quote-review.json");
  if (!existsSync(ledgerPath)) return new Map();
  let ledger;
  try {
    ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));
  } catch {
    addIssue({ code: "invalid-review-ledger", severity: "failure", line: 0, detail: "book-build/quote-review.json is not valid JSON." });
    return new Map();
  }
  if (!Array.isArray(ledger.waivers)) {
    addIssue({ code: "invalid-review-ledger", severity: "failure", line: 0, detail: "quote-review.json must contain a waivers array." });
    return new Map();
  }

  const waivers = new Map();
  for (const waiver of ledger.waivers) {
    if (!waiver || typeof waiver.issue !== "string" || !waiver.issue || typeof waiver.reason !== "string" || !waiver.reason.trim()) {
      addIssue({ code: "invalid-waiver", severity: "failure", line: 0, detail: "Every waiver needs an issue identifier and a non-empty reason." });
      continue;
    }
    if (waivers.has(waiver.issue)) {
      addIssue({ code: "duplicate-waiver", severity: "failure", line: 0, detail: `Duplicate waiver: ${waiver.issue}` });
      continue;
    }
    waivers.set(waiver.issue, waiver);
  }
  return waivers;
}

function collectEvidenceRecords(value, records = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectEvidenceRecords(item, records);
  } else if (value && typeof value === "object") {
    if (value.source && typeof value.source === "object" && typeof value.source.file === "string" && typeof value.source.quote === "string") {
      records.push(value.source);
    }
    for (const child of Object.values(value)) collectEvidenceRecords(child, records);
  }
  return records;
}

function auditEvidence(bookDir, addIssue) {
  const manifestPath = path.join(bookDir, "book-build", "source-manifest.json");
  if (!existsSync(manifestPath)) return;
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch {
    addIssue({ code: "invalid-source-manifest", severity: "failure", line: 0, detail: "book-build/source-manifest.json is not valid JSON." });
    return;
  }
  if (!Array.isArray(manifest.files) || typeof manifest.source_root !== "string") {
    addIssue({ code: "invalid-source-manifest", severity: "failure", line: 0, detail: "source manifest needs source_root and files." });
    return;
  }
  const manifestFiles = new Set(manifest.files.map((file) => file.path));
  const sourceRoot = manifest.source_root;
  for (const jsonPath of walkJson(path.join(bookDir, "book-build"))) {
    if (jsonPath === manifestPath || jsonPath.endsWith(`${path.sep}quote-review.json`)) continue;
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(jsonPath, "utf8"));
    } catch {
      continue;
    }
    for (const source of collectEvidenceRecords(parsed)) {
      if (!manifestFiles.has(source.file)) {
        addIssue({ code: "source-file-not-in-manifest", severity: "failure", line: 0, detail: `${source.file} is not in source-manifest.json.` });
        continue;
      }
      const sourcePath = path.join(sourceRoot, source.file);
      if (!existsSync(sourcePath)) {
        addIssue({ code: "missing-source-file", severity: "failure", line: 0, detail: `Source file is unavailable: ${sourcePath}` });
        continue;
      }
      const sourceText = readFileSync(sourcePath, "utf8");
      if (!sourceText.includes(source.quote) && !stripEpubFootnoteLinks(sourceText).includes(stripEpubFootnoteLinks(source.quote))) addIssue({ code: "excerpt-absent-from-source", severity: "failure", line: 0, detail: `Evidence quote is absent from ${source.file}.` });
      if (source.section_is_literal === true && (typeof source.section !== "string" || !sourceText.includes(source.section))) addIssue({ code: "stale-source-anchor", severity: "failure", line: 0, detail: `Literal evidence anchor is absent from ${source.file}.` });
      if (typeof source.quote_sha256 === "string") {
        const hash = createHash("sha256").update(source.quote).digest("hex");
        if (hash !== source.quote_sha256) addIssue({ code: "stale-excerpt-hash", severity: "failure", line: 0, detail: `Evidence quote hash is stale for ${source.file}.` });
      }
    }
  }
}

export function auditBook({ bookDir, release = false }) {
  const absoluteBookDir = path.resolve(bookDir);
  const issues = [];
  const addIssue = ({ code, severity, notePath = "book-build", line = 0, detail }) => {
    issues.push({ id: `${notePath}:${line}:${code}`, code, severity, notePath, line, detail });
  };
  const waivers = loadLedger(absoluteBookDir, addIssue);
  let quoteCount = 0;

  for (const file of walkMarkdown(path.join(absoluteBookDir, "notes"))) {
    const notePath = path.relative(absoluteBookDir, file).split(path.sep).join("/");
    const markdown = readFileSync(file, "utf8");
    for (const block of quoteBlocks(markdown)) {
      quoteCount += 1;
      const attributionIndexes = block.paragraphs
        .map((paragraph, index) => (EM_DASH_ATTRIBUTION.test(paragraph) ? index : -1))
        .filter((index) => index >= 0);
      const attributionIndex = attributionIndexes.at(-1);
      if (attributionIndex === undefined) {
        addIssue({ code: "missing-attribution", severity: "failure", notePath, line: block.line, detail: "Source quotation has no final reader-facing attribution." });
      } else if (attributionIndexes.length !== 1 || attributionIndex !== block.paragraphs.length - 1) {
        addIssue({ code: "ambiguous-quote-citation", severity: "failure", notePath, line: block.line, detail: "An attribution must be one final blockquote paragraph." });
      }

      const sourceParagraphs = block.paragraphs.filter((paragraph) => !EM_DASH_ATTRIBUTION.test(paragraph));
      const quote = readerQuote(sourceParagraphs.join(" ").trim());
      if (!quote) {
        addIssue({ code: "missing-quote-prose", severity: "failure", notePath, line: block.line, detail: "A quoted citation has no source prose." });
        continue;
      }
      if (sourceParagraphs.some((paragraph) => PROVENANCE_IN_QUOTE.test(paragraph))) {
        addIssue({ code: "provenance-in-quote", severity: "failure", notePath, line: block.line, detail: "Internal provenance must be outside the visual quotation." });
      }

      const isFormula = FORMULA.test(quote);
      const englishWords = wordCount(quote);
      if (!HANGUL.test(quote) && !isFormula && englishWords <= 10) {
        addIssue({ code: "short-english-quote", severity: "warning", notePath, line: block.line, detail: `English quotation has only ${englishWords} words.` });
      }
      if (!SENTENCE_END.test(quote)) {
        addIssue({ code: "incomplete-excerpt-risk", severity: "warning", notePath, line: block.line, detail: "Quotation does not end as a complete sentence; review context or record a waiver." });
      }

      if (attributionIndex !== undefined) {
        const attribution = block.paragraphs[attributionIndex];
        const editorialTail = attribution.match(/\bon\b[^:]*:\s*(.+)$/iu)?.[1];
        if (editorialTail) {
          addIssue({ code: "editorial-interpretation-in-citation", severity: "failure", notePath, line: block.line, detail: "Move interpretation after a citation out of the reader-facing attribution." });
          const setup = [...block.precedingLines].reverse().find((line) => line.trim() && !line.trim().startsWith("#"));
          if (setup && containsSetup(editorialTail, setup)) addIssue({ code: "citation-duplicates-setup", severity: "warning", notePath, line: block.line, detail: "Citation tail substantially repeats the preceding setup." });
        }
        if (attribution.length > quote.length * 3) addIssue({ code: "attribution-longer-than-quote", severity: "warning", notePath, line: block.line, detail: "Reader-facing attribution is disproportionately longer than the quoted prose." });
      }
    }
  }

  auditEvidence(absoluteBookDir, addIssue);
  const issueIds = new Set(issues.map((issue) => issue.id));
  for (const [issueId] of waivers) {
    if (!issueIds.has(issueId)) addIssue({ code: "stale-or-unknown-waiver", severity: "failure", line: 0, detail: `Waiver does not match a current issue: ${issueId}` });
  }
  for (const issue of issues) {
    const waiver = waivers.get(issue.id);
    if (issue.severity === "warning" && waiver) issue.waived = true;
  }
  const hardFailures = issues.filter((issue) => issue.severity === "failure");
  const unresolvedWarnings = issues.filter((issue) => issue.severity === "warning" && !issue.waived);
  return {
    bookDir: absoluteBookDir,
    quoteCount,
    issues,
    hardFailures,
    unresolvedWarnings,
    exitCode: hardFailures.length || (release && unresolvedWarnings.length) ? 1 : 0,
  };
}

function usage() {
  return "Usage: node scripts/book-rewrite/audit-quote-integrity.mjs [--release] [--persist-audit] <book-dir>";
}

// Persist the audit outcome into quote-review.json (preserving waivers) so
// the release closure gate can bind a passed audit to the exact notes tree.
export function persistAuditOutcome({ bookDir, release, report }) {
  const absoluteBookDir = path.resolve(bookDir);
  const ledgerPath = path.join(absoluteBookDir, "book-build", "quote-review.json");
  let ledger = { waivers: [] };
  if (existsSync(ledgerPath)) {
    try {
      ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));
    } catch {
      ledger = { waivers: [] };
    }
  }
  ledger.audit = {
    status: report.exitCode === 0 ? "passed" : "failed",
    release: release === true,
    notes_inventory_sha256: notesInventoryHash(absoluteBookDir),
    quote_count: report.quoteCount,
    hard_failures: report.hardFailures.length,
    unresolved_warnings: report.unresolvedWarnings.length,
    audited_at: new Date().toISOString(),
  };
  writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
  return ledgerPath;
}

function main(argv) {
  const args = argv.filter((argument) => argument !== "--");
  const release = args[0] === "--release";
  const persist = args.includes("--persist-audit");
  const positional = args.filter((argument) => !argument.startsWith("--"));
  const bookDir = positional[0];
  if (!bookDir || positional.length !== 1) {
    console.error(usage());
    return 2;
  }
  const report = auditBook({ bookDir, release });
  for (const issue of report.issues) {
    console.log(`${issue.severity.toUpperCase()} ${issue.id} ${issue.detail}${issue.waived ? " (reviewed)" : ""}`);
  }
  console.log(`Audited ${report.quoteCount} quote blocks: ${report.hardFailures.length} hard failures, ${report.unresolvedWarnings.length} unresolved warnings.`);
  if (persist) {
    persistAuditOutcome({ bookDir, release, report });
    console.log("Persisted audit outcome to book-build/quote-review.json.");
  }
  return report.exitCode;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
