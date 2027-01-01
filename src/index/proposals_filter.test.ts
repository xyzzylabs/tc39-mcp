import { describe, it, expect } from "vitest";
import {
  filterProposals,
  findProposal,
  splitMeetingNotes,
  type FilterableProposal,
} from "./proposals_filter.js";

const P = (o: Partial<FilterableProposal>): FilterableProposal => ({
  slug: "x",
  name: "X",
  stage: "3",
  champions: [],
  spec: "262",
  ...o,
});

const ALL = [
  P({ slug: "temporal", name: "Temporal", stage: "3", champions: ["Philipp"], spec: "262" }),
  P({ slug: "intl-thing", name: "Intl Thing", stage: "2", champions: ["Ujjwal"], spec: "402" }),
  P({ slug: "decorators", name: "Decorators", stage: "3", champions: ["Kristen"], spec: "262" }),
];
const slugs = (ps: FilterableProposal[]) => ps.map((p) => p.slug);

describe("filterProposals", () => {
  it("filters by spec (the filter the Worker was missing)", () => {
    expect(slugs(filterProposals(ALL, { spec: "402" }))).toEqual(["intl-thing"]);
  });

  it("filters by exact stage", () => {
    expect(slugs(filterProposals(ALL, { stage: "3" }))).toEqual(["temporal", "decorators"]);
  });

  it("accepts stage 4 as another name for finished", () => {
    const ps = [P({ slug: "done", stage: "finished" }), P({ slug: "x", stage: "3" })];
    expect(slugs(filterProposals(ps, { stage: "4" }))).toEqual(["done"]);
  });

  it("expands `active` to stages 2, 2.7 and 3", () => {
    const every = ["0", "1", "2", "2.7", "3", "finished", "inactive"].map((stage) =>
      P({ slug: stage, stage }),
    );
    expect(slugs(filterProposals(every, { stage: "active" }))).toEqual(["2", "2.7", "3"]);
  });

  it("filters by champion (case-insensitive substring)", () => {
    expect(slugs(filterProposals(ALL, { champion: "phil" }))).toEqual(["temporal"]);
  });

  it("filters by `contains` over name + slug", () => {
    expect(slugs(filterProposals(ALL, { contains: "decorat" }))).toEqual(["decorators"]);
  });

  it("combines filters with AND and preserves index order", () => {
    expect(slugs(filterProposals(ALL, { spec: "262", stage: "3" }))).toEqual([
      "temporal",
      "decorators",
    ]);
  });

  it("returns everything when no filter is set", () => {
    expect(filterProposals(ALL, {})).toHaveLength(3);
  });
});

describe("meeting notes", () => {
  const notes = [{ date: "2025-09", url: "https://example.com/notes" }];
  const entries = [
    { ...P({ slug: "a", name: "Alpha" }), spec: "262", meeting_notes: notes },
    { ...P({ slug: "a", name: "Alpha Intl" }), spec: "402" },
  ];

  it("splits notes out of the rows and re-attaches them on lookup", () => {
    const index = splitMeetingNotes(entries);
    expect(index.proposals[0]).not.toHaveProperty("meeting_notes");
    expect(findProposal(index, "a")).toEqual(entries[0]);
  });

  it("doesn't attach one spec's notes to the other spec's proposal", () => {
    expect(findProposal(splitMeetingNotes(entries), "alpha intl")).toEqual(entries[1]);
  });
});

describe("findProposal", () => {
  it("prefers an exact slug over a name match", () => {
    const proposals = [P({ slug: "x", name: "decorators" }), P({ slug: "decorators" })];
    expect(findProposal({ proposals }, "decorators")).toBe(proposals[1]);
  });

  it("matches names case-insensitively, and returns null otherwise", () => {
    expect(findProposal({ proposals: ALL }, "TEMPORAL")?.slug).toBe("temporal");
    expect(findProposal({ proposals: ALL }, "nope")).toBeNull();
  });
});
