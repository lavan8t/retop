# Consolidated Goldfish Review — app-parity findings

**Target:** `docs/research/app-parity-findings.md` (whole file, lines 1–26; no implementation-plan section, so DetailedRange is N/A)
**Mode:** Consolidated report with all review rubrics (stages 5–9)
**Review date:** 27 Nov 2026

## Reviewer status

| Stage | Reviewer | Status |
| --- | --- | --- |
| 5 | `egm-zoom-out` | completed |
| 5 | `egm-inventive-catalyst` | completed |
| 6 | `egm-comprehension` | completed |
| 7 | `egm-design` | completed |
| 7 | `egm-structural` | completed |
| 7 | `egm-style` | completed |
| 8 | `egm-zoom-out` | completed |
| 9 | `egm-implementation-readiness` | completed |
| 9 | `egm-codebase-details` | completed |
| 9 | `egm-style` | completed |

## Priority summary

| Severity | Count | Consolidated items |
| --- | --- | --- |
| 🔴 Blocker | 8 raw → 4 actions | B1–B4 |
| 🟡 Major | 27 raw → 6 actions | M1–M6 |
| 🟢 Nit | 12 raw → 3 actions | N1–N3 |

Individual reports are in `docs/review/`: `zoom_out_report.md`, `comprehension_report.md`, `critic_report.md`, `intermediate_zoom_out_report.md`, `implementation_readiness_report.md`, plus the raw `_stage*_*.md` files.

---

## 🔴 B1 — Pin the canonical reference; stop reopening a settled rule

ADR 0001 already decides fidelity: judge against the app's current UI through the token translation sheet, not against the screenshot. The findings present this as an unresolved disagreement between the two reports. Neither report actually disagrees — the translation sheet says "port roles, not screenshot literals" and the capability audit takes no position on precedence. The real defect is that the translation sheet cites an uncommitted app working tree with no commit hash, so the reference cannot be reproduced.

**Action:** state that ADR 0001 governs, pin a commit or freeze a snapshot of the app tree, treat `p1-home.png` as illustrative, and remove the phrase "the reports disagree about which reference wins."

## 🔴 B2 — Draw the scope boundary; name the smallest shippable unit

The destination lists four surfaces, but the findings fold in a dedicated-calendar rewrite, deterministic IDs, a sync anchor date and four unmodelled app concepts without saying whether any of them ship. ADR 0001 limits the effort to four surfaces and defers sync ownership to a separate ticket. Without a boundary, every open item reads as in-scope and the work becomes a schema change plus an OAuth migration.

**Action:** define the smallest shippable unit as the four surfaces against existing storage and the existing write path. Put the sync rewrite, App Events, Class Overrides, Merged Class Slots, multi-semester continuity, academic leave and peer-calendar selection explicitly outside this map, each with a one-line reason. Critic advice to put the concepts "in Goals with a schema" is rejected: it silently converts a UI port into a data-model rebuild.

## 🔴 B3 — Treat the sync rewrite as a decision gate, not a slice

`CALENDAR_SYNC_AGREEMENT.md:73,75-77` forbids `extendedProperties` and defines dedup with a hash of drafted IDs plus an owned-ID map; ADR 0013 line 19 mandates `extendedProperties.private` metadata and reverting external edits. The findings collapse both into "Retop wins any conflict." Three hard-to-reverse operations — deleting old events from the primary calendar, reverting user edits made in Google Calendar, and broadening to the restricted `calendar` scope with re-consent — have no consent step, no user warning, no rollback, no interactive re-consent path from a non-interactive token flow, and no verified OAuth client.

**Action:** state once that the rewrite is a separately approved decision, name which document governs the extension port and why, and keep the trust-boundary controls: explicit confirmation before deletion, deletion limited to IDs in the old map, logged non-blocking failures, interactive re-consent, a verified OAuth client before release, a `regNo`+email storage scope with a written migration and rollback, and a defined unlink flow. Leave the mechanism design to that ticket. Do not cut the trust-boundary items.

## 🔴 B4 — Label this document as research, not an implementation plan

It fails the Implementation Readiness Standard: no file boundary with Create/Modify/Delete marks, no steps, schemas, migration, rollback, test plan or phases. Its own seven open questions are handed to the implementer undecided.

**Action:** add a one-line status at the top saying this is an input to implementation planning, not the task definition. Produce the executable spec in ticket #27 before any implementation work.

---

## 🟡 M1 — Calibrate claims to the evidence

Several sentences assert more than their sources support:

- "All the Material 3 colour roles it needs" and "map onto them directly" — the translation sheet lists four exceptions: no transparent token, no named alpha tokens, no `surfaceTint` equivalent, attendance roles only approximate.
- "A few small type sizes" — the sheet lists ten unsourced sizes, no Title font family, no radius or space tokens, and missing component geometry.
- "Largest gap" — no metric is given.
- "That decision is hard to reverse" — ADR 0013 narrows this to moving later from one-way to two-way sync; the scope change, calendar creation and ID map are reversible.
- "The reports do not yet say whether the popup behaviour is part of the port" — the translation sheet does specify a pointer-events plus WAAPI/FLIP mechanism; only inclusion in scope is undecided.
- "Seven states" — the count is correct (`AcademicPriorityResolver.kt:19-123`), but neither cited report states it and the target names none of the states or missing fields.
- "Firefox does not support View Transitions" — the audit scopes this to the declared minimum 142; a reviewer reports that Firefox 144 supports the API. Verify before relying on the blanket claim.

**Action:** replace each with the exact claim and a citation.

## 🟡 M2 — Choose one motion mechanism, not two

Stage 8 rejects the Critic's advice to name FLIP as a second engine for four surfaces. The existing crossfade constants and the global reduced-motion kill-switch already cover the surfaces; shared-element transitions are a speculative fidelity goal on a browser baseline that cannot support them.

**Action:** cut shared-element motion for this map, reuse the existing crossfades, and state that any future View Transition needs a JS `matchMedia` guard because the CSS kill-switch does not cover it.

## 🟡 M3 — Add a short architecture with the reuse inventory

The findings compress everything reusable into one colour-roles sentence. Both source reports identify `applyTheme()` and `--md-sys-color-*`, motion helpers and the reduced-motion kill-switch, `LazyCalendarDay`, `SolidStatCard`, `SyncManager`, the snap pager, ICS row merging and `semesterContinuity.ts`. Genuinely new pieces are a couple of tokens, two new components (Live Brief Card, Academic Stat Cards) and sync storage.

**Action:** put this component-and-data-flow map into one short Architecture section. Do not copy implementation mechanisms such as `startViewTransition()` or `getBoundingClientRect()` into a findings document.

## 🟡 M4 — Keep alternatives short

The Critic asks for ADR options carried forward, four sync alternatives with trade-offs, and an economics section on event volume, pagination and quota. Stage 8 identifies this as an altitude drop with unmeasured numbers.

**Action:** keep one comparison — current write-only primary-calendar path versus the rewrite — tied to a decision gate. Move the matrix and economics to the sync ticket if it is accepted.

## 🟡 M5 — Make the document readable cold

"Wayfinder map", "the accepted design", "the accepted decision documents", "the calendar sync agreement", the four app concepts, "the saved screenshot", "Compose" and "seven states" are used without definition or linkage.

**Action:** name and link ADR 0001, ADR 0013, the sync agreement and the app commit at first use; give each app concept one line; name `p1-home.png`; link to where the seven states are enumerated. Do not expand each into its own section.

## 🟡 M6 — State minimal, grounded acceptance checks

**Action:** token/role assertions from the translation sheet, one responsive check per surface using its pager breakpoints, one reduced-motion assertion per new animation, and — in the sync ticket — deterministic-ID and diff unit tests. Do not invent an unmeasured visual-fidelity metric.

---

## 🟢 N1 — Resolve the stale agreement checkbox

The audit calls it satisfied on an older reading; the Critic reports it is still unchecked and that sections 2/2a now impose requirements the extension does not meet. Remove the item from the stress-test list or mark it closed against the current text with a link.

## 🟢 N2 — Use source terminology

"Destination" → "scope"; "ideas" → "concepts" or "data models"; "main calendar" → `calendars/primary/events`; "simple crossfades", "plain coloured boxes" and "expressive spring motion" → the mechanisms named in the reports; "sync rewrite" → the audit's exact term.

## 🟢 N3 — Consistent links

Use the same issue-link style for the map as the two source reports.

---

## Traceability matrix

| Raw finding | Consolidated action |
| --- | --- |
| Stage 5 zoom-out B1; inventive #2; stage 7 F7; stage 8 B1; stage 9 codebase #1 | B1, M1 |
| Stage 5 zoom-out B2; stage 7 F10; stage 8 B1; stage 9 #3 | B2 |
| Stage 7 design F2, F3; stage 8 M5; stage 9 #4 | B3 |
| Stage 9 readiness B1, B2; stage 7 structural F1 | B4 |
| Stage 7 style M1–M4, N1–N5; stage 9 style #1–#9; stage 6 F5; stage 9 codebase #6 | M1 |
| Stage 5 zoom-out M "exact style"; stage 8 M4; stage 7 design F8; stage 9 #7 | M2 |
| Stage 5 zoom-out M "reuse inventory"; stage 8 B2, M8; stage 9 codebase #5 | M3 |
| Stage 7 design F1, F4; stage 8 M3 | M4 |
| Stage 6 F1–F8; stage 7 structural F3; stage 8 M6 | M5 |
| Stage 8 N10; stage 5 N "test strategy"; stage 7 structural F2; stage 9 #8, #9 | M6 |
| Stage 5 N "stale checkbox"; inventive #3; stage 7 design F8; stage 8 N9; stage 6 F7 | N1 |
| Stage 7 style N1–N5; stage 7 structural F5; stage 9 style nits | N2, N3 |

## Contested facts carried forward

- **Seven Live Brief states:** two reviewers verified them in `AcademicPriorityResolver.kt:19-123`; the two research reports do not enumerate them. Keep the count only with that citation.
- **Firefox View Transitions:** the capability audit scopes the gap to the declared 142 baseline; one reviewer reports support from version 144 using external documentation. Verify with current browser docs before treating the blanket claim as fact.
- **Sync agreement checkbox:** the audit says satisfied; the critic says the current agreement gained requirements. Re-read the current agreement text before deciding.

## What this review did not check

No visual comparison against `p1-home.png`, no reproduction of the app working-tree commit, no independent verification of browser support outside the declared baseline, and no rerun of the test suite. The five stage reports and raw reviewer files remain in `docs/review/` for audit.
