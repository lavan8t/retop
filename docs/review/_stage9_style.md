# Style review — app-parity-findings.md

Mode: REVIEW. Range: lines 1–26 (whole file). Context: `app-style-translation-sheet.md`, `extension-capability-audit.md`.

The document is mostly a faithful, dry summary. The problems are concentrated in a few sentences that overclaim what the two reports proved, omit the parts the reports actually list, or leave an implementation decision unnamed. Findings below are ordered by severity.

## Major

1. **Line 12 — "The extension already has all the Material 3 colour roles it needs … The app's roles map onto them directly."**
   Both absolutes are contradicted by the cited translation sheet. That report lists `Color.Transparent` with **no token** (row 18), alpha copies with **no named token** (row 19), `surfaceTint = Transparent` with **no equivalent** (row 20), and `LocalAttendanceColorRoles` as only **approximate** (row 21). "All" and "directly" tell a reader the theming slice needs no token work, which is wrong.
   Action: **CALIBRATE** — name the exact-match set and the four documented gaps in the same sentence.

2. **Line 12 — "The gaps are in radii, a few small type sizes, alpha tints, and motion."**
   "A few small type sizes" understates the translation sheet's type-scale section (rows 29–37): `titleLarge`, `titleMedium`, `micro`, `caption`, `compact`, `subtitle`, `displayXl`, `displayHero`, `pico`, and a missing Title font family. The sentence also omits documented component-geometry gaps — connected day cells, stat-card order flip, and the sync grouped shape (translation sheet section 4 and conflict items 1–6). A reader scoping the theming and Calendar slices from this sentence will miss most of the work.
   Action: **CALIBRATE** — replace "a few small type sizes" with the listed gaps and add component geometry to the gap list, or reduce the sentence to "documented gaps are listed in the translation sheet."

3. **Line 8 — "Every ported surface must work across phone and tablet widths."**
   No breakpoint values are given, and neither context report defines them. "Phone and tablet widths" is not a measurable acceptance condition; a reviewer cannot tell whether a given layout passes. This is the only responsive requirement in the document, so its vagueness propagates to all four slices.
   Action: **CALIBRATE** — state the concrete widths or name the source that defines them, or mark the breakpoints as a decision still to be made.

4. **Line 14 — "Google Calendar sync is the largest gap."**
   A ranking with no metric. By number of storage changes, permission changes, or irreversibility the other slices may rank differently; the sentence gives the reader no basis to check it. It also steers priority before the sync rewrite is scoped.
   Action: **CALIBRATE** — state the axis ("largest in scope of permission and data changes") or **DROP** the ranking.

5. **Line 14 — "That decision is hard to reverse."**
   A hedge with no named decision and no stated consequence for an operator. The irreversible steps in the audit are the one-time legacy primary cleanup (which deletes events) and the OAuth scope broadening with re-consent; "hard to reverse" does not tell a reader which one, or what choice it informs. As written it is a generic warning attached to the whole preceding paragraph.
   Action: **CALIBRATE / RELOCATE** — name the exact step and move the caveat to the sentence where the user authorises it.

6. **Line 23 — "The reports do not yet say whether the popup behaviour is part of the port."**
   This misstates the evidence. The translation sheet specifies a web mechanism for popup drag-dismiss and velocity snapback (row 73) and for shared-element tile↔popup motion (row 71). The reports therefore do describe the popup behaviour; the genuinely open question is the product-scope decision, which is a different claim. A reader may conclude no implementation guidance exists when there is guidance.
   Action: **CALIBRATE** — separate "mechanism documented" from "inclusion in the four-slice scope undecided."

7. **Line 24 — "The Live Brief Card needs seven states."**
   Neither cited report enumerates seven states. The translation sheet mentions individual brief variants and the modal but gives no count. A specific number that appears in neither source cannot be verified from this document, and it sets a concrete expectation for implementation readiness.
   Action: **CALIBRATE** — cite the source of "seven states" or **DROP** the number.

8. **Line 24 — "Several depend on data the extension does not have."**
   "Several" is unquantified and the missing data is unnamed. Combined with finding 7, the reader cannot determine which states to build or what fallback to design. The reports identify the absent data (App Event, Class Override, merged slot, semester continuity — audit section 4 and this document line 16), but this sentence does not connect them to the card states.
   Action: **CALIBRATE** — name the states and the specific missing data fields.

9. **Whole document — the seven items in "Points that need stress-testing" are not mapped to the four slices or to a decision owner or exit condition.** The document names open questions but never says which slice each one blocks or who resolves it. A fresh reader cannot prioritise or tell whether a slice is ready to start.
   Action: **CALIBRATE** — add a one-line mapping from each open point to a slice and to the decision needed to close it.

## Nit

10. **Line 8 — "The map's destination is to port …"**
    "Destination" is a metaphor for "goal" or "scope" and adds no information. Use "The map's scope is to port …".

11. **Lines 12 and 23 — "simple crossfades", "plain coloured boxes", "expressive spring motion".**
    "Simple" and "plain" are minimising judgments, not facts. "Expressive" is a branding term that does not describe the mechanism. Replace with the mechanism named in the reports: "crossfades", "coloured boxes with a tooltip", "spring motion".

12. **Line 16 — "Four app ideas have no stored form …"**
    "Ideas" understates what the audit calls concrete app concepts/data models. Use "concepts" or "data models" to match the cited source terminology.

13. **Line 26 — "… the sync rewrite."**
    Informal shorthand for the one-way reconciliation rewrite. Use the term the audit uses so the reader can find the source section.

## Kept (not findings)

- Line 21 — "wallpaper colours and haptics … cannot exist in a browser extension": backed by the audit (no wallpaper seed API; no native haptics).
- Line 22 — Firefox lacks View Transitions and needs a second motion path: backed by the audit's Firefox baseline and FLIP fallback.
- Line 25 — one unchecked agreement item already satisfied: matches audit section 5.
- Line 26 — no test strategy proposed: matches both reports.
