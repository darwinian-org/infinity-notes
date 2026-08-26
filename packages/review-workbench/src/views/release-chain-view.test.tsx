import {render, screen} from "@testing-library/react";
import {describe, expect, it} from "vitest";
import {ReleaseChainView} from "./release-chain-view";

describe("ReleaseChainView", () => {
  it("renders remote records as read-only evidence with the first incomplete transition", () => {
    render(<ReleaseChainView steps={[
      {kind: "plan", status: "verified", hash: "a".repeat(64)},
      {kind: "target verification", status: "pending", hash: null},
      {kind: "activation", status: "not-started", hash: null},
    ]} />);
    expect(screen.getByText("Read-only release evidence")).toBeInTheDocument();
    expect(screen.getByText("Next: target verification")).toBeInTheDocument();
    expect(screen.queryByRole("button", {name: /activate|apply|close/i})).not.toBeInTheDocument();
  });
});
