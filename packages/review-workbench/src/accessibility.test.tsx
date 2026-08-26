import {render, screen} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {beforeEach, describe, expect, it} from "vitest";
import {App} from "./app";

const session = {presentationId: "book-a", title: "Book A", gateId: "graph-approved",
  prerequisiteGate: "gap-accepted", packetId: "a".repeat(64), status: "ready" as const, blockers: [],
  changedArtifacts: [], materialQuestions: ["Is the graph architecture sound?"], publicPreviewEligible: false,
  humanDecisionRequired: true, agentVerificationRequired: false};

describe("review workbench accessibility", () => {
  beforeEach(() => localStorage.clear());

  it("exposes one main landmark, ordered headings, and labelled controls", () => {
    const {container} = render(<App session={session} onDecision={() => {}} />);
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("heading", {level: 1, name: "Graph Approved"})).toBeInTheDocument();
    expect(screen.getByLabelText("Reviewer identity")).toBeInTheDocument();
    expect(screen.getByLabelText("Reviewer role")).toBeInTheDocument();
    expect(screen.getByLabelText("Review rationale")).toBeInTheDocument();
    const ids = [...container.querySelectorAll("[id]")].map((element) => element.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("supports keyboard-only traversal through the final review controls", async () => {
    const user = userEvent.setup();
    render(<App session={session} onDecision={() => {}} />);
    await user.tab();
    expect(screen.getByLabelText("Reviewer identity")).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText("Reviewer role")).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText("Review rationale")).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("checkbox", {name: /material questions/i})).toHaveFocus();
  });
});
