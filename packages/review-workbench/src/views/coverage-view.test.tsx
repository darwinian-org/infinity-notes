import {render, screen} from "@testing-library/react";
import {describe, expect, it} from "vitest";
import {CoverageView} from "./coverage-view";

describe("CoverageView", () => {
  it("surfaces material gaps and exclusions before aggregate counts", () => {
    render(<CoverageView units={[{sourceUnitId: "unit-1", heading: "One", synopsis: "Synopsis", role: "Argument",
      voice: "Primary text", classification: "substantive", concepts: ["Class"], claimIds: ["C1"],
      gaps: ["Missing qualification"], exclusions: ["Title ornament"]}]} />);
    expect(screen.getByRole("heading", {name: "Missing qualification"})).toBeInTheDocument();
    expect(screen.getByText("Title ornament")).toBeInTheDocument();
    expect(screen.getByText("1 claim")).toBeInTheDocument();
  });
});
