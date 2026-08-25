import {render, screen} from "@testing-library/react";
import {describe, expect, it} from "vitest";
import {App} from "./app";

describe("review workbench", () => {
  it("puts the gate decision and first material question in the first view", () => {
    render(<App session={{
      presentationId: "the-communist-manifesto",
      title: "The Communist Manifesto",
      gateId: "gap-accepted",
      prerequisiteGate: "mapped",
      packetId: "a".repeat(64),
      status: "ready",
      blockers: [],
      changedArtifacts: ["book-build/claim-ledger.json"],
      materialQuestions: ["Does every source unit have adequate coverage?"],
      publicPreviewEligible: false,
      reviewPolicyState: "anchored", reviewPolicySha256: "b".repeat(64),
      expectedReviewer: {identity: "Human Reviewer", role: "accountable editor"},
    }} />);
    expect(screen.getByRole("heading", {name: "Gap acceptance"})).toBeInTheDocument();
    expect(screen.getByText("Does every source unit have adequate coverage?")).toBeInTheDocument();
    expect(screen.getByText("1 changed artifact")).toBeInTheDocument();
    expect(screen.getByRole("button", {name: "Approve review"})).toBeDisabled();
    expect(screen.getByRole("region", {name: "Decision authority"})).toHaveTextContent("Human Reviewer");
  });

  it("puts blockers above review controls and disables decision entry", () => {
    render(<App session={{
      presentationId: "book-a", title: "Book A", gateId: "graph-approved", prerequisiteGate: "gap-accepted",
      packetId: "b".repeat(64), status: "blocked", blockers: ["thread skeleton is missing"],
      changedArtifacts: [], materialQuestions: ["Is the graph complete?"], publicPreviewEligible: false,
    }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("thread skeleton is missing");
    expect(screen.queryByLabelText("Reviewer identity")).not.toBeInTheDocument();
  });

  it("renders the registered evidence view before decision controls", () => {
    render(<App session={{presentationId: "book-a", title: "Book A", gateId: "gap-accepted",
      prerequisiteGate: "mapped", packetId: "c".repeat(64), status: "ready", blockers: [],
      changedArtifacts: [], materialQuestions: ["Is coverage complete?"], publicPreviewEligible: false,
      view: "coverage", viewData: {sourceUnits: [{sourceUnitId: "unit-1", heading: "Manifesto",
        synopsis: "Primary argument", role: "Primary text", voice: "Primary text", classification: "substantive",
        concepts: ["Class"], claimIds: ["C1"], gaps: [], exclusions: []}], claims: [], threads: []}
    }} />);
    expect(screen.getByRole("heading", {name: "Every unit, voice, and role"})).toBeInTheDocument();
    expect(screen.getByRole("heading", {name: "Material gaps before counts"})).toBeInTheDocument();
  });
});
