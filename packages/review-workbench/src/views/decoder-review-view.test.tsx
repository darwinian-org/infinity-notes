import {render, screen} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {describe, expect, it, vi} from "vitest";
import {DecoderReviewView} from "./decoder-review-view";

describe("DecoderReviewView", () => {
  it("puts repair-needed dimensions before accepted dimensions", () => {
    render(<DecoderReviewView decoders={[{id: "C1", title: "Class Struggle", kind: "concept", role: "central",
      path: "concepts/Class Struggle.md", noteHash: "a".repeat(64), sourceUnits: ["unit-9"], dimensions: [
        {name: "definition", score: 2, rationale: "Source-specific definition."},
        {name: "boundaries", score: 1, rationale: "Nearest neighbor remains generic."},
      ]}]} />);
    expect(screen.getByRole("heading", {name: "Boundaries needs repair"})).toBeInTheDocument();
    expect(screen.getByText("Nearest neighbor remains generic.")).toBeInTheDocument();
    expect(screen.getByText("1 repair-needed dimension")).toBeInTheDocument();
  });

  it("emits complete decoder score records as the reviewer edits the rubric", async () => {
    const user = userEvent.setup();
    const onScoresChange = vi.fn();
    render(<DecoderReviewView decoders={[{id: "class", title: "Class", kind: "concept", role: "central",
      path: "concepts/Class.md", noteHash: "a".repeat(64), sourceUnits: ["unit-1"],
      dimensions: [{name: "definition", score: 0, rationale: ""}]}]} onScoresChange={onScoresChange} />);
    await user.selectOptions(screen.getByLabelText("Class definition score"), "2");
    await user.type(screen.getByLabelText("Class definition rationale"), "The definition is source-specific and sufficient.");
    expect(onScoresChange).toHaveBeenLastCalledWith([expect.objectContaining({id: "class",
      note_sha256: "a".repeat(64), dimensions: [{dimension: "definition", score: 2,
        rationale: "The definition is source-specific and sufficient."}]})]);
  });
});
