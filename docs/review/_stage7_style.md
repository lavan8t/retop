# Style review — app-parity-findings.md

Review mode. Target: all 26 lines of `docs/research/app-parity-findings.md`. Evidence used: `app-style-translation-sheet.md` and `extension-capability-audit.md`, plus the source files they cite. No separate prose style standard was supplied; the criteria are objective, verifiable, calibrated claims and no redundant or subjective phrasing.

## What is wrong

The document overstates what the extension has, ranks gaps without a criterion, and ends its sync paragraph with a warning that names neither the action nor the person who must decide. Three factual claims about the two reports do not match the reports. The rest is concise and mostly accurate; the remaining issues are word choice and precision.

No blockers.

## Major

### M1 — "all the Material 3 colour roles it needs" overstates the evidence

- **Severity**: Major
- **Affected Scope**: "What the reports establish", line 12.
- **Style Rationale**: `CALIBRATE`. The translation sheet's colour table marks `Color.Transparent` as "NO token", `surfaceTint = Transparent` as "NO equivalent", alpha copies as "NO named token", and `LocalAttendanceColorRoles` as "approximate (M3 success/warning seeds, not app roles)". The sentence "The extension already has all the Material 3 colour roles it needs" and "The app's roles map onto them directly" therefore outrun the evidence, and the document's own gap list (radii, type sizes, alpha tints, motion) omits the transparent fill, surfaceTint and attendance-role cases. Narrow the claim to "the named M3 colour roles are generated at runtime and most app roles map directly; transparent fills, surfaceTint, alpha copies and attendance roles are exceptions" and point to the translation sheet's colour table.

### M2 — "largest gap" has no criterion

- **Severity**: Major
- **Affected Scope**: "What the reports establish", line 14.
- **Style Rationale**: `CALIBRATE`. "Largest" is a superlative with no stated measure. The same document lists four data-model gaps that need new storage and schema, so a reader cannot tell why sync ranks above them. State the measure (scope of work, number of changed systems, or irreversibility) or remove the ranking and say what the sync work changes.

### M3 — "That decision is hard to reverse" names no decision and no operator

- **Severity**: Major
- **Affected Scope**: "What the reports establish", line 14 (final sentence).
- **Style Rationale**: `CALIBRATE`, then `RELOCATE` to the cleanup step. The antecedent of "that decision" is unclear: it could mean re-consent, the new storage scope, or the one-time cleanup. The concrete irreversible action in the capability audit is the one-time cleanup of legacy events in the primary calendar, which deletes data. The sentence is hedged, gives the reader no decision to make, and leaves the destructive step unnamed. Replace it with a statement that names the deletion and the consent it requires, and place it at the point where the operator chooses to run the cleanup.

### M4 — "The reports disagree about which reference wins" does not match the reports

- **Severity**: Major
- **Affected Scope**: "Points that need stress-testing", item 1, line 20.
- **Style Rationale**: `CALIBRATE`. The translation sheet resolves this in section 6.5 with "Port roles, not screenshot literals"; the capability audit does not discuss reference precedence at all. Attributing a disagreement to both reports is unsupported. State the actual positions: the translation sheet gives precedence to ADR roles over screenshot literals, the capability audit lists constraints without ranking references, and the app working tree has not been reconciled with either.

## Nit

### N1 — Subjective adjectives in the motion summary

- **Severity**: Nit
- **Affected Scope**: line 12.
- **Style Rationale**: "expressive spring motion" and "simple crossfades" are judgments, not mechanisms. The sources name `RetopMotion.spatial()`, `PAGE_CROSSFADE` and the duration/easing tokens. Replace the adjectives with those names, for example "spring-based spatial transitions and shared-element transitions, while the extension has crossfade effects and no shared-element code".

### N2 — "Four app ideas" is imprecise

- **Severity**: Nit
- **Affected Scope**: line 16.
- **Style Rationale**: The capability audit calls these "app concepts" with declared data models. "Ideas" suggests sketches rather than the persisted models the next sentence describes. Use "concepts" or "data models".

### N3 — "plain coloured boxes" contradicts the cited source

- **Severity**: Nit
- **Affected Scope**: line 24.
- **Style Rationale**: The translation sheet section 6.3 describes fixed rounded-xl/2xl/3xl cells by breakpoint, a today ring, an accent number and no connections; that is not "plain". Use the concrete differences from the translation sheet. The "with a tooltip" part is accurate (`src/pages/calendar.tsx:623` sets `title=` on the day cell), so keep it.

### N4 — "main calendar" imprecise

- **Severity**: Nit
- **Affected Scope**: line 14.
- **Style Rationale**: The capability audit names `calendars/primary/events`; "primary calendar" is the exact term. Use it.

### N5 — "Several" is unquantified

- **Severity**: Nit
- **Affected Scope**: line 28.
- **Style Rationale**: "Several depend on data the extension does not have" is a claim about current data coverage with no count or names. Name the states and the missing fields, or mark it explicitly as an open question to investigate.

## Checked, not flagged

These were tested against the evidence and are accurate as written:

- Wallpaper colours and haptics "cannot exist in a browser extension" — capability audit sections 1 and 2, ADR 0001.
- Firefox lacks View Transitions and needs a second motion path — capability audit section 2, `manifest.firefox.json` baseline.
- The unchecked agreement item is already satisfied — capability audit section 5.
- Neither report proposes a test strategy — neither context document has a test section.
- "no shared-element code" — zero hits for `startViewTransition` and `::view-transition` per capability audit section 2.
- "seven states" for the Live Brief Card — `LiveBriefCard.kt` defines seven `LiveBriefState` variants.
- The reports do not settle popup port scope or Live Brief fallback behaviour — neither context document defines either.
