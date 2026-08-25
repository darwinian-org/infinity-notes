import {render, screen} from "@testing-library/react";
import {describe, expect, it} from "vitest";
import {OperationReviewView} from "./operation-review-view";

describe("OperationReviewView", () => {
  it("separates observation, authority, planned effect, and mutation fence", () => {
    render(<OperationReviewView evidence={{title: "Checkpoint restore", observation: "checkpoint hashes verified",
      authority: "reviewed restore plan", plannedEffect: "replace approved roots", mutationFence: "epoch 4 / attempt-a",
      problems: []}} />);
    expect(screen.getByText("Observation")).toBeInTheDocument();
    expect(screen.getByText("Authority")).toBeInTheDocument();
    expect(screen.getByText("Planned effect")).toBeInTheDocument();
    expect(screen.getByText("Mutation fence")).toBeInTheDocument();
    expect(screen.getByText("epoch 4 / attempt-a")).toBeInTheDocument();
  });
});
