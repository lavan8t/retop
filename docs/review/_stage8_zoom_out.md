# Stage 8 — Intermediate Zoom Out review

**Target:** `docs/research/app-parity-findings.md`, full file (lines 1–26). No implementation-plan section exists.
**Context read:** `app-style-translation-sheet.md`, `extension-capability-audit.md`, Stage 5 `zoom_out_report.md`, `comprehension_report.md`, `critic_report.md`.
**Mode:** REVIEW (document audit against the Zoom-Out Standard).

## Bottom line

The document is still a 26-line summary plus seven open questions. Nothing the Comprehension or Critic stages proposed has been written into it, so every "addition" is still only a proposal. Two things are wrong at the top level.

First, the high-level architecture and the scope boundary are still absent. The document names four slices and then folds in an irreversible sync rewrite and four unmodelled app concepts without saying which of these this map actually ships. A fresh reader cannot find a smallest shippable unit.

Second, several of the Critic's proposed additions would make the document worse if applied literally. Turning a research-findings note into a full spec — alternatives matrix, sync economics, acceptance thresholds, a migration design, an unlink flow — is an altitude drop. Those belong in the sync decision ticket, not here. The right move is a short architecture section and an explicit boundary, not more sections.

Findings follow, blockers first. Each carries severity, affected scope and the simplicity rationale.

---

## Blocker 1 — Scope boundary is still undefined (Stage 5 Blocker, unresolved)

- **Affected Scope:** lines 8, 14, 16, 24; Critic "Scope is ambiguous for the four unmodelled app concepts" and "Missing standard sections"; ADR 0001.
- **Problem:** The destination is four surfaces. Line 14 pulls the dedicated-calendar rewrite into slice 4. Line 16 lists App Events, Class Overrides, Merged Class Slots and timeline continuity as neutral findings, and the audit adds academic leave, peer-calendar selection and extra App Event fields that the target omits. There is no statement of what ships first or what is explicitly out. The Critic's suggestion to put the four concepts "in Goals with a schema" is the wrong branch: that silently converts a UI port into a data-model rebuild.
- **Simplicity rationale:** Without a boundary, every open item reads as in-scope, so effort expands to a schema change plus an OAuth migration. Name one smallest shippable unit — four surfaces against existing storage and the existing write path — and write every other item down as excluded. This is root-problem focus (Standard §1) and minimal data flow (§2).

## Blocker 2 — No architecture or data flow, and the proposed fix invites weeds

- **Affected Scope:** whole file; Critic "Missing standard sections" (Proposed Architecture).
- **Problem:** Nowhere does the document say what carries each ported surface, where theme tokens live, where motion primitives live, or how sync data reaches Google. The two source reports already contain the raw material: `applyTheme()` and `--md-sys-color-*`, `motion.ts` plus the reduced-motion kill-switch, `LazyCalendarDay`, `SolidStatCard`, `SyncManager`, the snap pager, ICS row merging and `semesterContinuity.ts`.
- **Simplicity rationale:** An Architecture section is needed, but it must stay at component and data-flow level. The translation sheet's mechanisms — `document.startViewTransition()`, `view-transition-name`, Pointer events plus WAAPI/FLIP, `getBoundingClientRect()` — are implementation detail. Copying them into a research-findings document is an altitude drop (Standard §3). Keep the architecture to one short map: reuse inventory plus the genuinely new pieces.

---

## Major 3 — The full alternatives/economics addition is scope creep

- **Affected Scope:** Critic "No alternatives evaluation" and "No cost or quota analysis for the sync rewrite"; line 14.
- **Problem:** The Critic wants ADR 0001's rejected options carried forward, four sync alternatives evaluated with cost/complexity/migration/data-loss trade-offs, and an economics section covering event volume, pagination, worst-case call count, quota exposure and OAuth review time.
- **Simplicity rationale:** For a pre-implementation findings note, one comparison matters: keep the current write-only primary-calendar path versus the rewrite. Everything else is premature. Event volume, pagination counts and OAuth verification timing are numbers nobody has measured and belong in the separate sync ticket once it is accepted. Adding them here is YAGNI and premature optimization (Standard §2). Keep a short alternatives note tied to a decision gate; drop the matrix and the economics.

## Major 4 — Two motion paths should be cut, not named

- **Affected Scope:** line 22; translation sheet §5; capability audit §2; Critic "Risk section records problems without mitigations" (second motion path); Stage 5 "Motion guidance is scattered" (unresolved).
- **Problem:** The Critic asks for the second path to be named as FLIP with a JS `matchMedia` guard. That commits the map to two motion engines for four surfaces: View Transitions in Chrome/Edge, FLIP in Firefox.
- **Simplicity rationale:** This is the wrong answer to "which mechanism?" The existing crossfade constants and the global reduced-motion kill-switch already cover four surfaces. Shared-element transitions are a speculative fidelity goal on a browser baseline (Firefox 142) that cannot support them. Cut shared-element motion for this map rather than building and guarding a fallback. One mechanism, no second path (Standard §2, minimal data flow). Note that a JS `matchMedia` guard is still required for any View Transition; reuse the kill-switch and avoid introducing the API at all here.

## Major 5 — Sync rewrite is still prose, not a decision gate; contradictions and destructive operations are hidden

- **Affected Scope:** line 14; capability audit §3 and §5; `CALENDAR_SYNC_AGREEMENT.md:73,75-77` versus ADR 0013 `:19`; Critic two Blocker findings on contradiction and destructive operations.
- **Problem:** Broader scope with re-consent, a Retop-owned calendar, deterministic IDs, per-`regNo` storage, authoritative deletion of "rogue" events, an anchor date and one-time legacy cleanup are stated as settled fact. They are not. The two sync documents directly contradict each other: ADR 0013 requires `extendedProperties.private` metadata and reverting external edits, while the agreement forbids `extendedProperties` and defines dedup through a hash plus an owned-ID map. "Retop wins any conflict" names no mechanism. One-time deletion from the primary calendar, reverting user edits, and the full restricted `calendar` scope are described with no consent step, no rollback and no interactive re-consent path from a non-interactive token flow.
- **Simplicity rationale:** The trust-boundary items must stay: explicit confirmation before deletion, deletion scoped to mapped IDs, non-blocking logged failures, interactive re-consent, a verified OAuth client before release, a written storage migration and an unlink flow. Do not cut those. But their mechanism design is not content for this findings document. State once that the rewrite is a separately approved decision, name the governing document and why, and leave the mechanics to that ticket. Bundling an unresolved, contradictory and destructive change into slice 4 is an architectural dead-end (Standard §2 and §4 trust boundaries). Code search confirms the new fields (`retopEventId`, `retopManaged`, `syncAnchorDate`) do not exist today and that `extendedProperties` is presently asserted absent, so this is genuinely new work, not a tweak.

## Major 6 — Context sufficiency fails for a fresh reader

- **Affected Scope:** lines 3, 14, 16, 21–24; Comprehension Findings 1–7; Critic "Traceability is missing."
- **Problem:** "Wayfinder map" is unexplained; "the app's accepted design" and "the accepted decision documents" are not named or linked; the four app concepts are capitalised but undefined; "seven states" has no count source and the missing data fields are not identified; "the saved screenshot" is not named (`p1-home.png`) or tied to the competing references; "the calendar sync agreement" is unnamed; "Compose" is unexpanded.
- **Simplicity rationale:** Standard §0 says review must fail when the objective cannot be determined. A fresh reader cannot tell what is being built or which reference governs it. The fix is minimal: name and link ADR 0001, ADR 0013, the sync agreement, the screenshot and the app commit at first use; give each of the four concepts one line; link to where the seven states are enumerated. Do not expand each into its own section — that would repeat the source reports.

## Major 7 — Fidelity bar is misstated; the real gap is small and partly new components

- **Affected Scope:** line 12; translation sheet §§1–4; Critic "Colour coverage and gap list are overstated"; ADR 0001 `:5`.
- **Problem:** "The extension already has all the Material 3 colour roles it needs" is not what the translation sheet says. It lists no token for transparent fills, no named alpha tints, no `surfaceTint` equivalent, only approximate attendance roles, no Title font family, seven unsourced type sizes, and no radius or space tokens. The Live Brief Card and Academic Stat Cards do not exist in `src/` at all — confirmed by search; only `LazyCalendarDay` and `SolidStatCard` do. "Exact style" therefore implies pixel matching across two toolkits including wallpaper colours, haptics and native shared-element motion, none of which can exist here.
- **Simplicity rationale:** Set the fidelity bar to the token translation: colour roles, type, radii, spacing, opacity and simple transitions. Cut the non-portable items explicitly. Split the remaining gap into a few tokens, two new components, and excluded items, with citations. That is the root problem; chasing "exact style" is symptom treatment (Standard §1).

## Major 8 — Reuse inventory is missing; fold it into Architecture, not a new list

- **Affected Scope:** lines 12 and 18–27; Stage 5 "No reuse inventory" (unresolved); Critic "Missing standard sections."
- **Problem:** Both source reports identify reusable primitives, but the findings compress reuse to one sentence about colour roles.
- **Simplicity rationale:** A standalone inventory is another section to maintain. Put the reuse statement inside the Architecture section: what exists today (colour machinery, motion helpers, kill-switch, `LazyCalendarDay`, `SolidStatCard`, `SyncManager`, snap pager, ICS row merging, `semesterContinuity.ts`) versus the few new pieces (a couple of tokens, two new components, sync storage). Search confirms there is no View Transitions usage, no Live Brief/Academic Stat component and no sync metadata fields, so the "new" list is short (Standard §4).

---

## Nit 9 — Stale agreement checkbox is carried forward as fact

- **Affected Scope:** line 25; capability audit §5; Critic "Risk section records problems without mitigations."
- **Problem:** The document says one unchecked agreement item is already satisfied. The audit resolves it on an older reading, while the Critic reports that the checkbox is still unchecked and sections 2/2a now impose requirements the extension does not meet. Comprehension Finding 7 adds that a reader cannot locate the item.
- **Simplicity rationale:** Low severity, but a wrong fact at line 25 corrodes trust in every other claim. Remove it from the stress-test list or mark it closed with the current evidence and link.

## Nit 10 — Acceptance criteria should stay minimal

- **Affected Scope:** line 8; Critic "Missing standard sections."
- **Problem:** "Phone and tablet widths" and "respect reduced motion" are not testable as written.
- **Simplicity rationale:** Add only checks that are already grounded in the cited reports: the translation sheet's pager breakpoints, one responsive check per surface, one reduced-motion assertion per new animation, and token/role assertions plus deterministic-ID and sync-diff unit tests for the sync ticket. Do not invent a visual-fidelity metric or an unmeasured threshold.

---

## What I did not check

I did not verify the Android working-tree commit that the translation sheet cites, so the "which reference wins" question remains open; pinning it is a prerequisite before any fidelity claim. I also did not re-derive the seven Live Brief states or the current text of `CALENDAR_SYNC_AGREEMENT.md` sections 2/2a beyond the Critic's report, so the contradiction at Finding 5 may be broader than stated. Risk: if the Critic's reading of the agreement is wrong, Finding 5's "governing document" step must be redone against the authoritative text before the decision gate is set.
