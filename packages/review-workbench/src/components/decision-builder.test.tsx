import {render, screen} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {beforeEach, describe, expect, it, vi} from "vitest";
import {DecisionBuilder} from "./decision-builder";

describe("DecisionBuilder", () => {
  beforeEach(() => localStorage.clear());
  it("enables one final decision only after material review, identity, role, and rationale", async () => {
    const user = userEvent.setup();
    const onDecision = vi.fn();
    render(<DecisionBuilder packetId={"a".repeat(64)} materialQuestionCount={3} onDecision={onDecision} />);
    const approve = screen.getByRole("button", {name: "Approve review"});
    expect(approve).toBeDisabled();
    await user.type(screen.getByLabelText("Reviewer identity"), "Independent Human");
    await user.type(screen.getByLabelText("Reviewer role"), "independent editor");
    await user.type(screen.getByLabelText("Review rationale"),
      "I reviewed the bound coverage, graph relationships, qualifications, and recorded gaps in the complete dossier.");
    await user.click(screen.getByRole("checkbox", {name: /material questions/i}));
    expect(approve).toBeEnabled();
    await user.click(approve);
    expect(onDecision).toHaveBeenCalledWith(expect.objectContaining({
      schema_version: 1,
      kind: "review/decision",
      packet_id: "a".repeat(64),
      status: "approved",
      reviewer: {identity: "Independent Human", role: "independent editor"},
    }));
  });

  it("requires artifact-specific rationale instead of generic approval", async () => {
    const user = userEvent.setup();
    render(<DecisionBuilder packetId={"a".repeat(64)} materialQuestionCount={1} onDecision={() => {}} />);
    await user.type(screen.getByLabelText("Reviewer identity"), "Independent Human");
    await user.type(screen.getByLabelText("Reviewer role"), "independent editor");
    await user.type(screen.getByLabelText("Review rationale"), "Looks good.");
    await user.click(screen.getByRole("checkbox", {name: /material questions/i}));
    expect(screen.getByRole("button", {name: "Approve review"})).toBeDisabled();
    expect(screen.getByText(/specific rationale/i)).toBeInTheDocument();
  });

  it("prefills and locks the designated accountable reviewer after policy anchoring", async () => {
    const user = userEvent.setup();
    const onDecision = vi.fn();
    render(<DecisionBuilder packetId={"b".repeat(64)} materialQuestionCount={1} onDecision={onDecision}
      expectedReviewer={{identity: "Human Reviewer", role: "accountable editor"}} />);
    const identity = screen.getByLabelText("Reviewer identity");
    const role = screen.getByLabelText("Reviewer role");
    expect(identity).toHaveValue("Human Reviewer");
    expect(role).toHaveValue("accountable editor");
    expect(identity).toBeDisabled();
    expect(role).toBeDisabled();
    expect(screen.getByText(/anchored accountable reviewer/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Review rationale"),
      "I reviewed the exact policy-bound graph, claims, distinctions, and qualifications in this dossier.");
    await user.click(screen.getByRole("checkbox", {name: /material questions/i}));
    await user.click(screen.getByRole("button", {name: "Approve review"}));
    expect(onDecision).toHaveBeenCalledWith(expect.objectContaining({reviewer: {
      identity: "Human Reviewer", role: "accountable editor"}}));
  });

  it("keeps decoder approval disabled until every required score and rationale is accepted", async () => {
    const user = userEvent.setup();
    const props = {packetId: "c".repeat(64), materialQuestionCount: 1, onDecision: vi.fn(),
      expectedReviewer: {identity: "Human Reviewer", role: "accountable editor"}, requireScores: true};
    const {rerender} = render(<DecisionBuilder {...props} scores={[{dimensions: [
      {dimension: "claim", score: 0, rationale: ""},
    ]}]} />);
    await user.type(screen.getByLabelText("Review rationale"),
      "I reviewed the bounded decoder sample and the complete score record against the rendered dossier.");
    await user.click(screen.getByRole("checkbox", {name: /material questions/i}));
    expect(screen.getByRole("button", {name: "Approve review"})).toBeDisabled();
    rerender(<DecisionBuilder {...props} scores={[{dimensions: [
      {dimension: "claim", score: 2, rationale: "The claim is source-specific and sufficient for this decoder role."},
    ]}]} />);
    expect(screen.getByRole("button", {name: "Approve review"})).toBeEnabled();
  });
});
