import {render, screen} from "@testing-library/react";
import {describe, expect, it} from "vitest";
import {SourceMapView} from "./source-map-view";

describe("SourceMapView", () => {
  it("makes source voice and paratext status visible", () => {
    render(<SourceMapView units={[
      {sourceUnitId: "unit-1", heading: "Introduction", synopsis: "A later interpretation.", role: "Interpretive frame", voice: "Later introduction", classification: "substantive", concepts: [], claimIds: [], gaps: [], exclusions: []},
      {sourceUnitId: "unit-2", heading: "Manifesto", synopsis: "The primary text.", role: "Primary argument", voice: "Primary text", classification: "substantive", concepts: ["Class"], claimIds: ["C1"], gaps: [], exclusions: []},
      {sourceUnitId: "unit-3", heading: "Catalog", synopsis: "Publisher matter.", role: "Excluded paratext", voice: "Publisher paratext", classification: "substantive", concepts: [], claimIds: [], gaps: [], exclusions: ["commercial matter"]},
    ]} />);
    expect(screen.getByText("Later introduction")).toBeInTheDocument();
    expect(screen.getByText("Primary text")).toBeInTheDocument();
    expect(screen.getByText("Publisher paratext")).toBeInTheDocument();
    expect(screen.getByText("commercial matter")).toBeInTheDocument();
  });
});
