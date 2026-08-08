// ABOUTME: Detects mathematics accidentally wrapped in Markdown inline-code spans.
// ABOUTME: Shares the authoring gate used for generated notes and canonical section records.

const CODE_SPAN_RE = /(?<!`)`([^`\n]+)`(?!`)/gu;
const LATEX_COMMAND_RE = /\\[A-Za-z]{2,}/u;

const isAcceptedInlineMath = (value) => {
  const content = value.slice(1, -1);
  return value.startsWith("$") &&
    value.endsWith("$") &&
    content.length > 0 &&
    !/[\s$]/u.test(content[0]) &&
    !/\s$/u.test(content);
};

const isTrappedMath = (value) =>
  isAcceptedInlineMath(value) && /[\p{L}\p{N}\\]/u.test(value.slice(1, -1));

const blankFencedCode = (content) => content.replace(
  /^(?:```|~~~)[\s\S]*?^(?:```|~~~)\s*$/gmu,
  (block) => block.replace(/[^\n]/gu, " "),
);

export function trappedMathSpans(content) {
  const spans = [];
  for (const [index, line] of blankFencedCode(String(content)).split(/\r?\n/).entries()) {
    for (const match of line.matchAll(CODE_SPAN_RE)) {
      const value = match[1];
      const code = isTrappedMath(value)
        ? "math-in-code-span"
        : !value.includes("$") && LATEX_COMMAND_RE.test(value)
          ? "latex-in-code-span"
          : null;
      if (code) spans.push({ code, line: index + 1, text: value });
    }
  }
  return spans;
}
