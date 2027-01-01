---
name: tc39-spec
description: >
  Look up ECMAScript language and Intl semantics from the TC39 specs
  (ECMA-262 + ECMA-402) via the unofficial tc39-mcp tools. Use when
  verifying JS language behavior, reading algorithm steps, resolving
  [[internal slots]] / %intrinsics% / ~symbols~, comparing editions,
  finding test262 coverage, or checking proposal status. Not affiliated
  with Ecma International or TC39.
---

# TC39 spec lookup (unofficial)

This plugin connects the hosted `tc39-mcp` MCP server. Prefer these
tools over guessing language semantics from training data. Every
useful answer should cite a clause id and the snapshot SHA from
`spec.about` / `spec.snapshots` when the user needs a reproducible cite.

Grok Bot does not surface MCP prompts, so treat the workflows below as
the prompt replacements.

## When to use

- "What does the spec say about …?" / ToNumber / OrdinaryGetOwnProperty / Intl
- Confirming edge-case JS behavior before writing or reviewing code
- Following who cites whom across clauses (or 262 ↔ 402)
- Diffing a clause between editions, or finding related test262 tests
- Checking whether a TC39 proposal exists and at what stage

## Default workflow

1. Call `spec.about` (or `spec.snapshots`) when you will cite the
   result — pin the SHA/edition you read.
2. Find the clause with `spec.search` (one spec) or
   `spec.global_search` (both). Ranking prefers AOID-exact matches.
   Pass `search_steps: true` only when you need "which clauses call X"
   style matches (slower, noisier).
3. Read with `clause.get { id, spec?, edition? }`.
4. Optionally follow with `spec.crossrefs` (`direction`,
   `include_cross_spec` for 262↔402), `spec.diff`, or
   `test262.search { esid: <clause-id> }`.

## Tool map

| Goal | Tool |
|---|---|
| What is this server serving? | `spec.about`, `spec.snapshots` |
| Find a clause | `spec.search`, `spec.global_search` |
| Read a clause | `clause.get`, `clause.list`, `clause.outline` |
| Notation `[[X]]` / `%X%` / `~X~` | `spec.symbol_resolve` |
| Intrinsics table | `spec.well_known_intrinsics` |
| Grammar / SDOs / tables | `spec.grammar`, `spec.sdo_index`, `spec.tables` |
| Edition delta | `spec.diff` |
| In + out references | `spec.crossrefs` |
| Conformance tests | `test262.search` |
| Proposal status | `proposal.list`, `proposal.get` |

## Hosted vs local limits

This marketplace plugin uses the **hosted** HTTP endpoint
(`https://mcp.xyzzylabs.ai/tc39/mcp`): **17 tools**, rate-limited to
30 req/min/IP. It does **not** expose `spec.history` or `test262.get`
(those need local git / on-disk test262). For all 19 tools, run
`npx tc39-mcp` as a stdio server instead.

## Editions and specs

- `spec`: `"262"` (default) or `"402"`
- `edition`: `"latest"` (current stable, es2026 today), `"main"` /
  `"draft"` / `"next"`, or a concrete `esYYYY` back to `es2016`
- Historical `main` pins: pass `at: "<sha-prefix>"` where supported

## Invariants

- Read-only. No tool mutates upstream data or runs user code.
- Empty results / `source: "none"` / `hint:` fields are normal — do
  not retry blindly; surface the hint.
- Independent project — not an official Ecma or TC39 publication.

## Privacy

Hosted calls send MCP traffic to `mcp.xyzzylabs.ai`. See
[`docs/privacy.md`](../../docs/privacy.md) and
https://mcp.xyzzylabs.ai/tc39/privacy.
