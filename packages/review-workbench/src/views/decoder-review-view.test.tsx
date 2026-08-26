import {render, screen} from "@testing-library/react";
import {describe, expect, it} from "vitest";
import {DecoderReviewView} from "./decoder-review-view";

const decoder = (dimensions: Array<{name: string; score: 0 | 1 | 2; rationale: string}>) => ({
  id: "C1", title: "Class Struggle", kind: "concept", role: "central",
  path: "concepts/Class Struggle.md", noteHash: "a".repeat(64), sourceUnits: ["unit-9"], dimensions,
});

describe("DecoderReviewView", () => {
  it("renders agent findings and rationales as read-only evidence", () => {
    render(<DecoderReviewView decoders={[decoder([
      {name: "definition", score: 2, rationale: "The definition is source-specific and coherent."},
      {name: "boundaries", score: 1, rationale: "The nearest-neighbor distinction remains generic."},
    ])]} />);
    expect(screen.getByRole("heading", {name: "1 agent finding requires repair"})).toBeInTheDocument();
    expect(screen.getByText("2 · verified")).toBeInTheDocument();
    expect(screen.getByText("1 · repair finding")).toBeInTheDocument();
    expect(screen.getByText("The nearest-neighbor distinction remains generic.")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("shows fresh dimensions as pending without defaulting or requesting human acceptance", () => {
    render(<DecoderReviewView decoders={[decoder([
      {name: "definition", score: 0, rationale: ""},
      {name: "operation", score: 0, rationale: ""},
    ])]} />);
    expect(screen.getByRole("heading", {name: "2 dimensions awaiting agent verification"})).toBeInTheDocument();
    expect(screen.getAllByText("Awaiting independent agent verification")).toHaveLength(2);
    expect(screen.queryByRole("button", {name: /accept all/i})).not.toBeInTheDocument();
  });

  it("reports a completed all-score-2 agent verification", () => {
    render(<DecoderReviewView decoders={[decoder([
      {name: "definition", score: 2, rationale: "The definition is source-specific and coherent."},
      {name: "operation", score: 2, rationale: "The operation explains the source-specific mechanism."},
    ])]} />);
    expect(screen.getByRole("heading", {name: "Agent verification passed"})).toBeInTheDocument();
    expect(screen.getByText(/supporting, non-operative evidence/i)).toBeInTheDocument();
  });
});
