import {render, screen} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {describe, expect, it} from "vitest";
import {ArgumentGraphView} from "./argument-graph-view";

describe("ArgumentGraphView", () => {
  it("lets a reviewer inspect a parent edge and sibling distinction", async () => {
    const user = userEvent.setup();
    render(<ArgumentGraphView threads={[
      {threadId: "root", name: "Central Answer", claimId: "C1", parentThreadId: null, relationship: null, depth: 1, approvalStatus: "candidate"},
      {threadId: "child", name: "Mechanism", claimId: "C2", parentThreadId: "root", relationship: "supports", depth: 2, approvalStatus: "candidate"},
    ]} claims={[
      {claimId: "C1", canonicalClaim: "The central answer.", distinction: "Root synthesis.", qualifications: [], evidenceUnits: ["unit-1"]},
      {claimId: "C2", canonicalClaim: "The mechanism supports it.", distinction: "Explains the causal step, not the conclusion.", qualifications: ["Applies under stated conditions."], evidenceUnits: ["unit-2"]},
    ]} />);
    await user.click(screen.getByRole("treeitem", {name: "Mechanism"}));
    expect(screen.getByLabelText("supports Central Answer")).toBeInTheDocument();
    expect(screen.getByText("Explains the causal step, not the conclusion.")).toBeInTheDocument();
    expect(screen.getByText("Applies under stated conditions.")).toBeInTheDocument();
  });
});
