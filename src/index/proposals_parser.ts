// Pure parsing helpers for the tc39/proposals markdown files. Lives
// separate from `build_proposals.ts` (the CLI script) so tests can
// import without triggering the index build's filesystem side effects.

import type { Spec } from "../spec/catalog.js";

/** One committee discussion listed in a proposal's "Meeting Notes" cell. */
export interface ProposalMeetingNote {
  /** Meeting date as the source lists it, normally `YYYY-MM`. */
  date: string;
  /** Link to the notes. Absent when the source lists the meeting without
   *  a link, which is usual for recent ones whose notes aren't out yet. */
  url?: string;
}

export interface ProposalEntry {
  /** Markdown link slug — the canonical id. Derived from the name for the
   *  few rows whose source gives no slug of their own. */
  slug: string;
  /** Human-readable name from the link text. */
  name: string;
  /** Resolved URL from the slug reference. */
  url?: string;
  /** Stage as labeled in the source heading (e.g. "0", "1", "2", "2.7",
   *  "3", "finished", "inactive"). */
  stage: string;
  /** Which TC39 spec the proposal targets: "262" (core language) or
   *  "402" (Intl). tc39/proposals tracks the two in parallel file sets
   *  — the root markdown files for ECMA-262, an `ecma402/` subdirectory
   *  for ECMA-402. */
  spec: Spec;
  authors: string[];
  champions: string[];
  test262_flag?: string;
  /** Edition a finished proposal is expected to ship in, e.g. `es2027`,
   *  from the source's "Expected Publication Year" column. */
  edition?: string;
  /** Why an inactive proposal stopped, e.g. `Withdrawn: …`, as plain text. */
  rationale?: string;
  /** Meetings where the proposal was discussed, in source order (newest
   *  first). Returned by `proposal.get`; `proposal.list` omits it. */
  meeting_notes?: ProposalMeetingNote[];
  /** Which file the row was harvested from. */
  source_file: string;
}

/** Build slug → url map from the link references at the bottom of a
 *  markdown file. Each line looks like `[slug]: <URL>` (URL may be
 *  bare or wrapped in `<>`). Keys are lowercased: markdown matches
 *  reference labels case-insensitively, and the source relies on it. */
export function buildSlugMap(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split("\n")) {
    const m = /^\s*\[([^\]]+)\]:\s*<?([^\s>]+)>?/.exec(line);
    if (!m) continue;
    out.set(m[1]!.toLowerCase(), m[2]!);
  }
  return out;
}

/** Trim a markdown cell: strip leading/trailing whitespace, replace
 *  HTML `<br />` tags with newlines, decode the few HTML entities
 *  tc39/proposals actually uses. */
export function cellText(cell: string): string {
  return cell
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/&?#8209;/g, "-") // the source sometimes drops the "&"
    .replace(/\s+/g, " ")
    .trim();
}

/** Split a multi-author / multi-champion cell on newlines and commas. */
export function splitPeople(cell: string): string[] {
  return cell
    .split(/\n|<br\s*\/?>/gi)
    .flatMap((s) => s.split(/,(?![^<>]*>)/))
    .map((s) => s.replace(/<sub>|<\/sub>/g, "").trim())
    .filter((s) => s.length > 0);
}

/** Replace markdown links (`[text][ref]`, `[text](url)`) with their text. */
function unlink(cell: string): string {
  return cell.replace(/\[([^\]]+)\](?:\[[^\]]*\]|\([^)]*\))/g, "$1");
}

/** Name and slug from a proposal cell. Almost every row is
 *  `[Name][slug]`; the source also has `[Name] [slug]`, `[Name][]` and
 *  plain text for proposals without a repository. */
export function parseProposalCell(cell: string): { name: string; slug: string } | null {
  const link = /\[([^\]]+)\]\s*\[([^\]]*)\]/.exec(cell);
  const name = link ? link[1]!.trim() : cellText(unlink(cell));
  if (!name) return null;
  return { name, slug: link?.[2] || slugify(name) };
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Parse a "Meeting Notes" cell: `<br />`-separated items, each either
 *  `-[2025-09][ref]` or, before the notes are published, a bare `-2025-09`.
 *  An item can link further days of the same meeting (`[2020-11][a] [[2]][b]`);
 *  each link becomes its own entry. */
export function parseMeetingNotes(
  cell: string,
  slugs: Map<string, string>,
): ProposalMeetingNote[] {
  const out: ProposalMeetingNote[] = [];
  for (const item of cell.split(/<br\s*\/?>/gi)) {
    const date = /\d{4}-\d{2}(?:-\d{2})?/.exec(cellText(unlink(item)))?.[0];
    if (!date) continue;
    const urls = [...item.matchAll(/\]\[([^\]]+)\]/g)]
      .map((m) => slugs.get(m[1]!.toLowerCase()))
      .filter((url) => url !== undefined);
    if (urls.length === 0) out.push({ date });
    for (const url of urls) out.push({ date, url });
  }
  return out;
}

/** Parse one source markdown file's text into ProposalEntry rows.
 *  `spec` tags every row, since the file's location (root vs the
 *  `ecma402/` subdirectory) is what distinguishes the two proposal
 *  tracks — the table shape is identical. */
export function parseProposalsMarkdown(
  text: string,
  sourceFile: string,
  defaultStage: string,
  spec: Spec,
): ProposalEntry[] {
  const slugs = buildSlugMap(text);
  const rows: ProposalEntry[] = [];

  const lines = text.split("\n");
  let currentStage = defaultStage;
  let inTable = false;
  let columns: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    // Track Stage headings.
    const h = /^###\s+Stage\s+(\S+)/.exec(line);
    if (h) {
      currentStage = h[1]!;
      inTable = false;
      columns = [];
      continue;
    }
    if (/^##\s/.test(line)) {
      inTable = false;
      columns = [];
      continue;
    }
    // Detect a markdown-table header row.
    if (line.startsWith("|") && line.includes("|") && !inTable) {
      const cells = line.split("|").map((s) => s.trim()).filter((s) => s.length > 0);
      // The next line should be a separator (---).
      const next = lines[i + 1] ?? "";
      if (/^\s*\|[\s:|\-]+\|/.test(next)) {
        columns = cells.map((c) => c.toLowerCase());
        inTable = true;
        i++; // skip the separator
        continue;
      }
    }
    if (inTable) {
      if (!line.startsWith("|")) {
        inTable = false;
        columns = [];
        continue;
      }
      const cells = line.split("|").slice(1, -1).map((s) => s);
      if (cells.length < 3) continue;
      const parsed = parseProposalCell(cells[0]!);
      if (!parsed) continue;
      const { name, slug } = parsed;
      const entry: ProposalEntry = {
        slug,
        name,
        stage: currentStage,
        spec,
        authors: [],
        champions: [],
        source_file: sourceFile,
      };
      // `[Name][]` defines its link under the name, not the derived slug.
      const url = slugs.get(slug.toLowerCase()) ?? slugs.get(name.toLowerCase());
      if (url) entry.url = url;
      // Map remaining columns.
      for (let c = 1; c < cells.length && c < columns.length; c++) {
        const col = columns[c]!;
        const value = cells[c]!;
        if (col.includes("author")) entry.authors = splitPeople(value);
        else if (col.includes("champion")) entry.champions = splitPeople(value);
        else if (col.includes("test262")) {
          const t = cellText(value);
          if (t) entry.test262_flag = t;
        } else if (col.includes("publication year")) {
          const year = /^\d{4}$/.exec(cellText(value))?.[0];
          if (year) entry.edition = `es${year}`;
        } else if (col.includes("rationale")) {
          const t = cellText(unlink(value));
          if (t) entry.rationale = t;
        } else if (col.includes("meeting notes")) {
          const notes = parseMeetingNotes(value, slugs);
          if (notes.length > 0) entry.meeting_notes = notes;
        }
      }
      rows.push(entry);
    }
  }
  return rows;
}
