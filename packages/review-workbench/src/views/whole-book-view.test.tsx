import {render, screen} from "@testing-library/react";
import {describe, expect, it} from "vitest";
import {WholeBookView} from "./whole-book-view";

describe("WholeBookView", () => {
  it("surfaces privacy and inventory blockers ahead of curation readiness", () => {
    render(<WholeBookView evidence={{welcomePaths: 7, concepts: 36, threads: 35, primaryShelf: "structures-power",
      identityLeaks: ["Reviewer Name in About.md"], visualProblems: [], navigationProblems: ["Welcome path misses root"]}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Reviewer Name in About.md");
    expect(screen.getByText("Welcome path misses root")).toBeInTheDocument();
    expect(screen.getByText("36 concepts · 35 threads")).toBeInTheDocument();
  });
});
