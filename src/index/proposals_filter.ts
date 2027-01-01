// Pure proposal.list filtering and proposal.get lookup, shared by the
// stdio server and the Cloudflare Worker so both apply the same spec /
// stage / champion / contains filters and resolve names the same way.
// Dependency-free (the Worker bundles it directly, like
// ../spec/catalog.ts).

import type { ProposalMeetingNote } from "./proposals_parser.js";

/** The minimal proposal shape the filters read. Structurally satisfied
 *  by the parser's `ProposalEntry` and the Worker's index rows. */
export interface FilterableProposal {
  slug: string;
  name: string;
  stage: string;
  champions: string[];
  spec?: string;
}

export interface ProposalFilters {
  /** Spec the proposal targets: `"262"` or `"402"`. */
  spec?: string;
  /** Exact stage match (`"0"`–`"3"`, `"finished"`, `"inactive"`), or
   *  `"active"` for stages 2, 2.7 and 3 together. `"4"` means `"finished"`. */
  stage?: string;
  /** Case-insensitive substring over the champion list. */
  champion?: string;
  /** Case-insensitive substring over the proposal name + slug. */
  contains?: string;
}

// Rows carry a concrete stage, so "active" has to be expanded. It is also
// the parser's label for a row in an active README that sits under no
// `### Stage N` heading, so it stays in the set.
const ACTIVE_STAGES = new Set(["2", "2.7", "3", "active"]);

/** Apply the proposal.list filters and return the matching subset in
 *  index order. Generic so each caller gets its own element type back;
 *  the caller applies any `limit`. */
export function filterProposals<T extends FilterableProposal>(
  proposals: T[],
  filters: ProposalFilters,
): T[] {
  const champion = filters.champion?.toLowerCase();
  const contains = filters.contains?.toLowerCase();

  let matches = proposals;
  if (filters.spec) matches = matches.filter((p) => p.spec === filters.spec);
  const stage = filters.stage === "4" ? "finished" : filters.stage;
  if (stage === "active") {
    matches = matches.filter((p) => ACTIVE_STAGES.has(p.stage));
  } else if (stage) {
    matches = matches.filter((p) => p.stage === stage);
  }
  if (champion) {
    matches = matches.filter((p) =>
      p.champions.some((c) => c.toLowerCase().includes(champion)),
    );
  }
  if (contains) {
    matches = matches.filter((p) =>
      (p.name + " " + p.slug).toLowerCase().includes(contains),
    );
  }
  return matches;
}

/** Meeting notes by `spec:slug`. The index keeps them beside the rows
 *  rather than in them: they are about two thirds of its size, and
 *  already-published servers return rows verbatim from `proposal.list`,
 *  so nesting them would triple that response. */
export type MeetingNotesBySlug = Record<string, ProposalMeetingNote[]>;

const notesKey = (p: { spec?: string; slug: string }) => `${p.spec}:${p.slug}`;

/** Separate meeting notes from parsed entries for the index file. */
export function splitMeetingNotes<
  T extends { spec: string; slug: string; meeting_notes?: ProposalMeetingNote[] },
>(entries: T[]): { proposals: Omit<T, "meeting_notes">[]; meeting_notes: MeetingNotesBySlug } {
  const meeting_notes: MeetingNotesBySlug = {};
  const proposals = entries.map(({ meeting_notes: notes, ...row }) => {
    if (notes) meeting_notes[notesKey(row)] = notes;
    return row;
  });
  return { proposals, meeting_notes };
}

/** Find one proposal by exact slug, else by case-insensitive name, with
 *  its meeting notes attached. `null` when nothing matches. */
export function findProposal<T extends FilterableProposal>(
  index: { proposals: T[]; meeting_notes?: MeetingNotesBySlug },
  name: string,
): (T & { meeting_notes?: ProposalMeetingNote[] }) | null {
  const lc = name.toLowerCase();
  const found =
    index.proposals.find((p) => p.slug === name) ??
    index.proposals.find((p) => p.name.toLowerCase() === lc);
  if (!found) return null;
  const notes = index.meeting_notes?.[notesKey(found)];
  return notes ? { ...found, meeting_notes: notes } : found;
}
