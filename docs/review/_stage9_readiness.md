# Implementation readiness review — app-parity-findings.md

## Verdict

This file is a research summary, not an implementation plan. It fails the Implementation Readiness Standard on every required element. It has no file-change list, no per-file logic changes, no data schemas, no migration steps, no test plan, and no phases. Its own section "Points that need stress-testing" (lines 18-27) records the decisions that are still open, so even as a requirements document it hands the implementer choices the standard forbids. Nothing here can be executed on a first attempt without guessing.

The review range is the whole file (1-27); there is no implementation-plan section to fall back on.

## Findings

### Finding 1 - Blocker
Affected scope: whole file, lines 1-27 (especially line 3 "written before any implementation" and line 27).
Finding: No executable plan. Line 3 states the two reports were "written before any implementation," and line 27 admits "Neither report proposes a test strategy." The document narrates what exists and what is missing, but never says which file to edit or what to write. The standard requires actionable steps, a file boundary, a test plan, and phases; all are absent.
Guidance: Treat this as an input to a separate implementation plan. The execution spec must enumerate exact files and per-file changes, tests, and phases. Until that exists, do not hand this file to an implementer as the task definition.

### Finding 2 - Blocker
Affected scope: lines 20, 22, 23, 24, 25 (zero-decision rule).
Finding: Five decisions are left open:
- line 20: the app working tree is uncommitted and differs from the accepted decision documents and the saved screenshot; "the reports disagree about which reference wins." No precedence is given and no commit or screenshot is pinned, so the implementer must pick the source of truth.
- line 22: Firefox lacks View Transitions; "a second motion path is needed" but no mechanism is chosen.
- line 23: whether the calendar popup with drag-to-dismiss is in scope is explicitly undecided.
- line 24: the Live Brief Card "needs seven states," several depend on data the extension lacks, and no fallback behaviour is settled.
- line 25: an unchecked agreement item is said to be satisfied, with no resolution.
Guidance: Resolve each before implementation. Pin the reference commit and screenshot and state precedence explicitly. Adopt a named Firefox fallback and a reduced-motion guard. Decide whether the popup behaviour ships. Enumerate the seven card states, their data sources, and fallbacks. Close or drop the agreement item.

### Finding 3 - Blocker
Affected scope: lines 8, 12, 14, 16; the two linked reports.
Finding: Target Scope & File Boundary missing. No repository-relative file path to create, modify, or delete appears in the document. The linked reports cite files (for example ext/pages/calendar.tsx, ext/pages/home.tsx, ext/components/SyncManager.tsx, ext/utils/google-calendar.ts, src/utils/settings-store.ts, src/styles/tokens.css, src/input.css, src/background.ts, manifest.json, manifest.firefox.json, src/store/slices/calendarSlice.ts), but those are research citations, not a change list. A Phase 5 write allowlist cannot be derived from them.
Guidance: Add an explicit create/modify/delete list of exact paths derived from the reports, and forbid adjacent refactors or new dependencies unless listed.

### Finding 4 - Blocker
Affected scope: line 14 (sync rewrite) and line 16 (new app concepts).
Finding: Migration and data-model details absent. Line 14 names the target sync design only in prose: "a separate calendar owned by Retop, fixed event IDs, a start date for syncing, and a rule that Retop wins any conflict." It states that a wider permission, user re-consent, new stored data, and a one-time cleanup of old events are needed, and that the decision is hard to reverse, but gives no scope string, calendar identity, ID algorithm, storage key, conflict/hash rule, anchor field, cleanup procedure, or rollback. Line 16 lists four app concepts with no schema, fields, types, or parsing rules.
Guidance: Spell out the concrete values from the capability audit and the app-side agreement/ADR: scope `calendar`, re-consent on reconnect, calendar `Retop (<regNo>)` with description `retop-regno:<regNo>` and `Asia/Kolkata`, deterministic ID `retop` + first 40 hex chars of SHA-256(`regNo|<id>`), 409 treated as PATCH, `extendedProperties.private` with {retopManaged, retopEventId, hash}, diff/delete rogue events, `syncAnchorDate`, and one-time legacy primary cleanup. Define storage keyed by regNo plus signed-in email and a rollback plan for the re-consent and ID-namespace change. For App Event / Quiz Placement, Class Override, Merged Class Slot, and Timeline Continuity, define fields, types, persistence, and parsing before any UI work.

### Finding 5 - Major
Affected scope: line 12, cross-check app-style-translation-sheet.md lines 18-21, 84-89.
Finding: The colour-readiness claim is too strong. Line 12 says the extension "already has all the Material 3 colour roles it needs" and that the app's roles "map onto them directly." The translation sheet lists real gaps: no token for transparent (line 18), no named tokens for alpha tints (line 19), no equivalent for surfaceTint (line 20), and attendance colours only approximate (line 21). An implementer reading line 12 may skip these.
Guidance: Replace the blanket statement with the exact gap list and the prescribed `color-mix()` mappings and values from the translation sheet.

### Finding 6 - Major
Affected scope: line 16, cross-check extension-capability-audit.md lines 35-40.
Finding: The data-model gap list is incomplete. Line 16 names four concepts. The capability audit also identifies academic leave (no leave model), peer-calendar selection, and additional details for App Events (`type`, `placement`, `boundClassOccurrenceKey`, course link) that the target doc omits. An implementer scoping from this file will miss them.
Guidance: Reconcile the list with capability audit section 4 and enumerate every gap with its required fields.

### Finding 7 - Major
Affected scope: lines 8 and 22, cross-check app-style-translation-sheet.md lines 71-73 and extension-capability-audit.md lines 17-19, 49.
Finding: Reduced-motion and browser-fallback handling is under-specified. Line 8 only says surfaces "must respect reduced motion." The global CSS kill-switch (input.css:64-79) does not cover View Transitions (translation sheet line 71), which need a JS `matchMedia('(prefers-reduced-motion: reduce)')` guard. The Firefox baseline (manifest.json strict_min_version 142.0) has no View Transitions, so a portable path is required; the capability audit suggests FLIP, but the target doc does not adopt it.
Guidance: Specify the FLIP fallback and the JS reduced-motion guard for View Transitions, and name which components use each path.

### Finding 8 - Major
Affected scope: lines 8 and 27.
Finding: Test plan absent, by admission at line 27. There are no cases for visual fidelity, responsive breakpoints, the sync rewrite, reduced motion, or cross-browser behaviour.
Guidance: Add concrete happy-path and edge-case tests, including the sync rewrite (deterministic IDs, 409 to PATCH, rogue-event deletion, anchor date, legacy cleanup) and the responsive and reduced-motion matrix.

### Finding 9 - Major
Affected scope: line 8, cross-check app-style-translation-sheet.md lines 63-64, 80.
Finding: "Every ported surface must work across phone and tablet widths" is not actionable. No breakpoints or per-component responsive rules are given. The translation sheet supplies pager-peek breakpoints (<380dp, <600dp) and a stat-card ordering flip at CGPA >=9, but the target doc neither adopts nor references them as decisions.
Guidance: Define the exact breakpoints and per-component behaviour, including the pager peek widths and the stat-card order flip.

### Finding 10 - Major
Affected scope: line 8, four slices.
Finding: No phasing or checkpoints. The four slices have dependencies: the sync rewrite needs new storage and a schema; several Live Brief states need data models; theming tokens precede UI; View Transitions precede motion work. The document gives no order and defines no stable, buildable state per phase.
Guidance: Partition the work into incremental phases and state the buildable and testable checkpoint at the end of each.

### Finding 11 - Nit
Affected scope: line 25.
Finding: The unchecked agreement item is flagged but not resolved. The capability audit (section 5) says it is stale and already satisfied; this document says the first report does not address it. Leaving it open invites an implementer to treat it as pending work or to ignore it without deciding.
Guidance: Mark it closed with the evidence (description order and `ext_*` keys already emitted), or state explicitly that it is not a requirement for this map.

## What I did not verify

I did not open the app-side CALENDAR_SYNC_AGREEMENT.md, ADR 0001, or ADR 0013; I relied on the two linked reports for their contents. I did not confirm that the app working-tree commit or screenshot is still current, so the source-of-truth conflict at line 20 may have changed since the reports were written.
