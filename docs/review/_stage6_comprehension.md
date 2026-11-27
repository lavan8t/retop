## What this proposes

The document gathers two earlier research reports and frames the work as a Wayfinder map item: porting four areas of the Android app into the browser extension — the Calendar screen, the Home timeline (with the Live Brief Card and Academic Stat Cards), theming and motion, and Google Calendar sync. It says the port must work at phone and tablet widths and must honour reduced-motion settings. Its summary is that the extension already has the Material 3 colour roles it needs, so the real gaps are radii, a few type sizes, alpha tints and motion (expressive spring and shared-element effects versus the extension's crossfades). For sync it describes a target design — a Retop-owned separate calendar, fixed event IDs, a sync start date and Retop-wins conflict handling — which it says requires broader permission, re-consent, new stored data and a one-time cleanup. It closes by listing seven open questions and noting that four app concepts have no stored form in the extension yet.

## How the existing system works, per this document

Per the document, the extension generates all its Material 3 colour roles from one chosen accent colour and writes them into CSS variables at runtime, and the app's roles map directly onto them. Its own motion is limited to simple crossfades with no shared-element code, and it lacks radius tokens and some of the app's small type sizes. For Google Calendar sync, the extension requests only write permission, writes to the user's main calendar and lets Google assign event IDs. Four app ideas — App Events, Class Overrides, Merged Class Slots and multi-semester timeline continuity — are said to have no stored representation in the extension yet.

## Findings

### Finding 1
- **Severity**: Nit
- **Affected Scope**: Lines 3 and 8 — "Wayfinder map `lavan8t/retop#18`", "The map's destination".
- **Discrepancy Description & Rationale**: "Wayfinder" is never explained. The link behind the issue reference points at GitHub, but a fresh reader cannot tell whether Wayfinder is a tool, a team, a board or a project phase, and "map" is then used as a noun with a "destination". State what it is once.

### Finding 2
- **Severity**: Major
- **Affected Scope**: Line 14 — "The app's accepted design"; line 20 — "the accepted decision documents".
- **Discrepancy Description & Rationale**: "Accepted" is doing real work here — it is presented as the authority for the sync target — but the document never says who accepted it, where it is recorded, or links to it. The linked capability audit names `CALENDAR_SYNC_AGREEMENT.md` and ADR 0013, but the target document itself does not, so a reader cannot find the design being described. Name and link the decision records at first use.

### Finding 3
- **Severity**: Major
- **Affected Scope**: Line 16 — "App Events, Class Overrides, Merged Class Slots, and multi-semester timeline continuity".
- **Discrepancy Description & Rationale**: All four are capitalised as if they were established concepts, yet none is defined in this document. "Merged Class Slots" is especially opaque: it could mean merging adjacent timetable blocks, or a quiz absorbing a class occurrence. The linked audit gives one-line glosses that themselves assume familiarity with the Android app's data model. Add a one-sentence definition of each, or link directly to the section that defines them.

### Finding 4
- **Severity**: Major
- **Affected Scope**: Line 14 — "a separate calendar owned by Retop, fixed event IDs, a start date for syncing, and a rule that Retop wins any conflict".
- **Discrepancy Description & Rationale**: Each element is named but not explained. A fresh reader cannot tell what "owned by Retop" means operationally (which Google account or calendar identity), what the start date scopes (backfill or forward-only sync), or what "Retop wins any conflict" does to an event a user edited in Google. These are the substance of the proposed change, so they need a plain-language explanation or a direct link to the mechanism.

### Finding 5
- **Severity**: Major
- **Affected Scope**: Line 24 — "The Live Brief Card needs seven states. Several depend on data the extension does not have ... the reports do not settle the fallback behaviour."
- **Discrepancy Description & Rationale**: "Seven states" is a precise count with no enumeration or source, and "data the extension does not have" is not identified. A reader cannot check the claim or understand which fallbacks are at issue. Either list the states and the missing data fields, or link to where they are enumerated.

### Finding 6
- **Severity**: Major
- **Affected Scope**: Line 20 — "the saved screenshot", "the reports disagree about which reference wins".
- **Discrepancy Description & Rationale**: The screenshot is never named or linked inside this document, so "which reference wins" cannot be evaluated by a new reader. The linked translation sheet refers to `p1-home.png`, but nothing in the target connects that name to "the saved screenshot". Identify the screenshot and the competing references explicitly.

### Finding 7
- **Severity**: Major
- **Affected Scope**: Line 25 — "one unchecked item in the calendar sync agreement is already satisfied. The first report does not address it."
- **Discrepancy Description & Rationale**: "The calendar sync agreement" is not named or linked here, and "the second/first research report" relies on remembering the bullet order at the top of the document. A fresh reader cannot locate the item being discussed. Name the agreement and quote or link the specific unchecked item.

### Finding 8
- **Severity**: Nit
- **Affected Scope**: Line 21 — "Some Compose details, such as wallpaper colours and haptics, cannot exist in a browser extension."
- **Discrepancy Description & Rationale**: "Compose" is not expanded (Jetpack Compose, the Android UI toolkit), and the impossibility claim is asserted without a reason. The linked capability audit supplies the reasons (no web API exposes wallpaper seed colours; no native haptics), but the target document does not. Add a brief why, or link to the constraint.
