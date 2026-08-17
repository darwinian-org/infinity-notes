// ABOUTME: Tests for the gen-book.mjs Infinity Notes book generator.
// ABOUTME: Covers concept note emission, thread note emission, and source reference building.

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  escapeSnippet,
  fmArray,
  emitConceptNote,
  emitThreadNote,
  buildConceptSourceRefs,
  buildThreadSourceRefs,
  resolveRelated,
} from "./gen-book.mjs";

// ---------------------------------------------------------------------------
// Minimal fixtures
// ---------------------------------------------------------------------------

const CFG = {
  meta: { id: "test-book", title: "Test Book", authors: ["Author A"] },
  labels: {
    "1": "Chapter 1: The Beginning",
    "2": "Chapter 2: The Middle",
    "3": "Chapter 3: The End",
  },
};

function makeConceptFull() {
  return {
    name: "Commodity",
    snippet: "An object produced for exchange.",
    synthesis:
      "A [[Commodity]] is an object satisfying a human want and destined for exchange. It has two aspects: [[Use-Value]] and [[Exchange-Value]].",
    key_examples: [
      {
        label: "Linen and coats as equivalent values",
        setup: "Marx opens with 20 yards of linen equaling 1 coat.",
        quote: "The valid exchange-values of a given commodity express something equal.",
        chapter_ref: "Chapter 1: The Beginning, on the value-form",
      },
    ],
    why_it_matters:
      "The commodity's double character explains why [[Surplus-Value]] arises and why [[Commodity Fetishism]] emerges.",
    chapters: new Set([1]),
    related: [],
  };
}

function makeConceptNoExamples() {
  return {
    name: "Value",
    snippet: "Congealed abstract labor.",
    synthesis: "[[Value]] is abstract labor materialized in commodities.",
    key_examples: [],
    why_it_matters: "",
    quote: "Value is the phantom of past labor.",
    chapters: new Set([1]),
    related: ["Commodity", "Exchange-Value"],
  };
}

function makeThreadFull() {
  return {
    name: "Exchange-Value Conceals a Common Substance",
    snippet: "Marx argues from exchange ratios to abstract labor.",
    claim: "Stable exchange proportions prove commodities share a common substance.",
    points: [
      {
        label: "Every commodity has two faces",
        concept_links: ["Commodity", "Use-Value"],
        text: "A [[Commodity]] satisfies a want (its [[Use-Value]]) but also bears [[Value]].",
        quote: "The utility of a thing makes it a use-value.",
        chapter_ref: "Chapter 1: The Beginning, on use-value",
      },
      {
        label: "Labor has a double character",
        concept_links: ["Abstract Labor"],
        text: "Concrete labor produces use-values; [[Abstract Labor]] produces value.",
        quote: "All labor is an expenditure of human labor-power.",
        chapter_ref: "Chapter 1: The Beginning, on labor's double character",
      },
    ],
    chapters: new Set([1]),
    children: ["Child Thread A"],
    parent: "Root Thread",
    uses: [],
  };
}

function makeThreadLegacy() {
  return {
    name: "Part One: Value Appears as Money",
    snippet: "Overview of Part One.",
    claim: "Value originates in labor and takes the form of money.",
    points: [
      "Every commodity is both use-value and value.",
      "The value-form develops into money.",
    ],
    chapters: new Set([1, 2]),
    children: [],
    parent: "Root Thread",
    uses: [],
  };
}

const allConcepts = new Map([
  ["Commodity", makeConceptFull()],
  ["Use-Value", { name: "Use-Value", snippet: "..." }],
  ["Exchange-Value", { name: "Exchange-Value", snippet: "..." }],
  ["Surplus-Value", { name: "Surplus-Value", snippet: "..." }],
  ["Commodity Fetishism", { name: "Commodity Fetishism", snippet: "..." }],
  ["Abstract Labor", { name: "Abstract Labor", snippet: "..." }],
  ["Value", makeConceptNoExamples()],
]);

const allThreads = new Map([
  ["Exchange-Value Conceals a Common Substance", makeThreadFull()],
  ["Part One: Value Appears as Money", makeThreadLegacy()],
  ["Root Thread", { name: "Root Thread" }],
  ["Child Thread A", { name: "Child Thread A" }],
]);

// ---------------------------------------------------------------------------
// escapeSnippet
// ---------------------------------------------------------------------------

describe("escapeSnippet", () => {
  test("replaces double quotes with single quotes", () => {
    assert.equal(escapeSnippet('He said "hello"'), "He said 'hello'");
  });

  test("leaves other characters unchanged", () => {
    assert.equal(escapeSnippet("plain snippet"), "plain snippet");
  });
});

// ---------------------------------------------------------------------------
// fmArray
// ---------------------------------------------------------------------------

describe("fmArray", () => {
  test("serializes a set to a sorted bracket array", () => {
    assert.equal(fmArray(new Set([3, 1, 2])), "[1, 2, 3]");
  });

  test("serializes a single-element set", () => {
    assert.equal(fmArray(new Set([5])), "[5]");
  });
});

// ---------------------------------------------------------------------------
// emitConceptNote — full rich schema
// ---------------------------------------------------------------------------

describe("emitConceptNote (full rich schema)", () => {
  let output;
  test("setup", () => {
    output = emitConceptNote(makeConceptFull(), allConcepts, allThreads, CFG);
  });

  test("has correct frontmatter type", () => {
    assert.match(output, /type: "concept"/);
  });

  test("synthesis appears in body", () => {
    assert.match(output, /satisfying a human want/);
  });

  test("synthesis inline links are preserved", () => {
    assert.match(output, /\[\[Commodity\]\]/);
    assert.match(output, /\[\[Use-Value\]\]/);
  });

  test("Key Examples section is present", () => {
    assert.match(output, /## Key Examples/);
  });

  test("example label is bold heading", () => {
    assert.match(output, /\*\*Linen and coats as equivalent values\*\*/);
  });

  test("example setup prose appears", () => {
    assert.match(output, /20 yards of linen/);
  });

  test("example quote is a blockquote", () => {
    assert.match(output, /> The valid exchange-values/);
  });

  test("example attribution uses chapter_ref", () => {
    assert.match(output, /— Chapter 1: The Beginning, on the value-form/);
  });

  test("Why It Matters section is present", () => {
    assert.match(output, /## Why It Matters/);
  });

  test("why_it_matters content appears", () => {
    assert.match(output, /\[\[Surplus-Value\]\]/);
    assert.match(output, /\[\[Commodity Fetishism\]\]/);
  });

  test("Source References section is present", () => {
    assert.match(output, /## Source References/);
  });

  test("does NOT contain flat Related Notes list", () => {
    assert.doesNotMatch(output, /## Related Notes/);
  });
});

// ---------------------------------------------------------------------------
// emitConceptNote — fallback when key_examples is empty
// ---------------------------------------------------------------------------

describe("emitConceptNote (fallback: no key_examples)", () => {
  let output;
  test("setup", () => {
    output = emitConceptNote(makeConceptNoExamples(), allConcepts, allThreads, CFG);
  });

  test("Key Examples section still present via fallback", () => {
    assert.match(output, /## Key Examples/);
  });

  test("old-style quote appears as blockquote", () => {
    assert.match(output, /> Value is the phantom of past labor/);
  });

  test("Related Notes fallback section appears when why_it_matters empty", () => {
    assert.match(output, /## Related Notes/);
  });
});

// ---------------------------------------------------------------------------
// emitThreadNote — rich structured points
// ---------------------------------------------------------------------------

describe("emitThreadNote (rich structured points)", () => {
  let output;
  test("setup", () => {
    output = emitThreadNote(makeThreadFull(), allConcepts, allThreads, CFG);
  });

  test("has correct frontmatter type", () => {
    assert.match(output, /type: "thread"/);
  });

  test("has parent frontmatter", () => {
    assert.match(output, /parent: "Root Thread"/);
  });

  test("claim appears in body", () => {
    assert.match(output, /Stable exchange proportions/);
  });

  test("argument step has bold label", () => {
    assert.match(output, /\*\*Every commodity has two faces\*\*/);
    assert.match(output, /\*\*Labor has a double character\*\*/);
  });

  test("argument step has concept links before em-dash", () => {
    assert.match(output, /\[\[Commodity\]\].*—/);
  });

  test("argument step body text appears", () => {
    assert.match(output, /satisfies a want/);
  });

  test("argument step has blockquote", () => {
    assert.match(output, /> The utility of a thing/);
    assert.match(output, /> All labor is an expenditure/);
  });

  test("argument step quote attribution appears", () => {
    assert.match(output, /— Chapter 1: The Beginning, on use-value/);
  });

  test("Sub-threads section is present", () => {
    assert.match(output, /## Sub-threads/);
    assert.match(output, /\[\[Child Thread A\]\]/);
  });

  test("Source References section is present", () => {
    assert.match(output, /## Source References/);
  });

  test("does NOT contain flat Related Concepts section", () => {
    assert.doesNotMatch(output, /## Related Concepts/);
  });
});

// ---------------------------------------------------------------------------
// emitThreadNote — legacy string points (config root/part threads)
// ---------------------------------------------------------------------------

describe("emitThreadNote (legacy string points)", () => {
  let output;
  test("setup", () => {
    output = emitThreadNote(makeThreadLegacy(), allConcepts, allThreads, CFG);
  });

  test("plain string points are rendered as numbered list items", () => {
    assert.match(output, /1\. Every commodity is both/);
    assert.match(output, /2\. The value-form develops/);
  });

  test("no bold labels for string points", () => {
    assert.doesNotMatch(output, /\*\*Every commodity\*\*/);
  });
});

// ---------------------------------------------------------------------------
// buildConceptSourceRefs
// ---------------------------------------------------------------------------

describe("buildConceptSourceRefs", () => {
  test("uses chapter_ref from key_examples when available", () => {
    const output = buildConceptSourceRefs(makeConceptFull(), CFG);
    assert.match(output, /## Source References/);
    assert.match(output, /Chapter 1: The Beginning/);
  });

  test("falls back to config label when no key_examples", () => {
    const c = { ...makeConceptNoExamples(), key_examples: [] };
    const output = buildConceptSourceRefs(c, CFG);
    assert.match(output, /## Source References/);
    assert.match(output, /Chapter 1: The Beginning/);
  });

  test("returns empty string when no chapters", () => {
    const c = { ...makeConceptFull(), chapters: new Set() };
    const output = buildConceptSourceRefs(c, CFG);
    assert.equal(output, "");
  });
});

// ---------------------------------------------------------------------------
// buildThreadSourceRefs
// ---------------------------------------------------------------------------

describe("buildThreadSourceRefs", () => {
  test("uses chapter_ref from structured points when available", () => {
    const output = buildThreadSourceRefs(makeThreadFull(), CFG);
    assert.match(output, /## Source References/);
    assert.match(output, /Chapter 1: The Beginning/);
  });

  test("falls back to config label for legacy string points", () => {
    const t = makeThreadLegacy();
    const output = buildThreadSourceRefs(t, CFG);
    assert.match(output, /Chapter 1: The Beginning/);
    assert.match(output, /Chapter 2: The Middle/);
  });
});

// ---------------------------------------------------------------------------
// resolveRelated
// ---------------------------------------------------------------------------

describe("resolveRelated", () => {
  test("resolves known concept names", () => {
    const result = resolveRelated(
      ["Commodity", "Exchange-Value"],
      allConcepts,
      allThreads,
      "Value"
    );
    assert.deepEqual(result, ["Commodity", "Exchange-Value"]);
  });

  test("resolves known thread names", () => {
    const result = resolveRelated(
      ["Exchange-Value Conceals a Common Substance"],
      allConcepts,
      allThreads,
      "Value"
    );
    assert.deepEqual(result, ["Exchange-Value Conceals a Common Substance"]);
  });

  test("excludes self from related", () => {
    const result = resolveRelated(
      ["Value", "Commodity"],
      allConcepts,
      allThreads,
      "Value"
    );
    assert.ok(!result.includes("Value"));
  });

  test("drops unknown names silently", () => {
    const result = resolveRelated(
      ["Unknown Concept", "Commodity"],
      allConcepts,
      allThreads,
      "Value"
    );
    assert.deepEqual(result, ["Commodity"]);
  });
});
