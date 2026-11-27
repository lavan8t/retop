# Zoom-out review — app-parity-findings.md

Scope reviewed: full file (lines 1-27). No implementation-plan section exists, so DetailedRange is N/A. Reviewed as an input to implementation planning, judged against `docs/adr/0001-translate-app-ui-into-extension-tokens.md`, `README.md`, and the two source reports.

The document's main failure: it lists open questions without applying decisions that already exist, and it presents a scope far larger than the accepted one without saying what is in or out.

## Findings

### Blocker — No canonical reference is named, and the existing decision is ignored
Affected scope: lines 3-8, 20; ADR 0001 line 14.

ADR 0001 already sets the fidelity rule: judge against the app's current UI through the token translation sheet, not against the screenshot. The target doc says "the reports disagree about which reference wins" and stops. That is not the real problem. The real problem is that the translation sheet's citations point into an uncommitted app working tree that has drifted from the accepted decision documents, so the sheet itself may be stale. Until one reference and its commit are pinned, every colour, radius and motion choice can be re-argued, and finished work can be invalidated by an uncommitted edit. Minimum fix: state that accepted decision documents plus the translation sheet at a named commit are authoritative, and that the screenshot and uncommitted tree are not. Then remove the screenshot from the fidelity bar.

### Blocker — Stated scope is four slices; actual scope is a data-model rebuild plus an irreversible sync rewrite
Affected scope: lines 8, 14, 16, 24; ADR 0001 lines 5 and 16.

ADR 0001 limits effort to four slices and says the rest of the app is out of scope. It also defers calendar sync ownership and OAuth scope to a separate ticket because the change is hard to reverse. The target doc folds the dedicated-calendar/OAuth rewrite into this map as slice 4, and lists four app concepts with no stored form (App Events, Class Overrides, Merged Class Slots, multi-semester continuity) as neutral "findings" without saying whether they are in scope. A fresh reader cannot identify the smallest thing that must ship. The default should be the opposite: port the four surfaces against existing storage and the existing write path, and keep the sync rewrite out unless the separate ticket has actually been accepted. Write every excluded item down as excluded instead of leaving it as an ambiguous gap.

### Major — The sync rewrite is treated as required rather than as a decision gate
Affected scope: lines 14, 25.

Broader OAuth scope with re-consent, a Retop-owned calendar, deterministic IDs, per-regNo storage, authoritative deletion of "rogue" events, a sync anchor date, and one-time legacy cleanup is a large irreversible commitment. The doc records "that decision is hard to reverse" and moves on. It does not ask the high-altitude question: is authoritative one-way reconciliation needed now, or do deterministic IDs on the current `calendars/primary/events` path (`google-calendar.ts`) remove most of the risk without new storage or re-consent? It also relays the stale agreement checkbox as "reports disagree" when the capability audit already shows the item is satisfied. Make this an explicit, separately-approved decision; do not smuggle it into a parity port. Reuse the existing ID map and write path — the audit itself notes that resetting the map duplicates events.

### Major — "Exact style" stays a target where the document admits it cannot be met
Affected scope: lines 12, 21-22; ADR 0001 line 5.

ADR 0001 already concedes there is no web equivalent for wallpaper colours, haptics and native shared-element transitions. The doc lists this as a stress-test point but never proposes cutting those targets. Keeping them means two motion engines (View Transitions plus a FLIP fallback for Firefox, which the manifest baseline does not support), bespoke drag-dismiss and spring code, and pixel matching across two engines. The cheapest defensible fidelity bar is the token translation itself: colour roles, type, radii, spacing, opacity and simple transitions. Drop wallpaper, haptics and shared-element motion on Firefox explicitly instead of leaving them as open work.

### Major — The reuse inventory is missing, so the cheapest path is invisible
Affected scope: lines 12, 18-27; source reports sections 1-5.

The two source reports already identify almost everything that exists, and I confirmed the files are present: `applyTheme()` and `--md-sys-color-*` (`settings-store.ts`, `tokens.css`), motion constants and keyframes plus the global reduced-motion kill-switch (`motion.ts`, `input.css`), `LazyCalendarDay`, `SolidStatCard`, `SyncManager`, the calendar and home pages (`pages/calendar.tsx`, `pages/home.tsx`), the `snap-x` pager pattern (`home.tsx:439`), ICS row merging (`ical-export.ts:249-303`), and `semesterContinuity.ts`. `startViewTransition` and `view-transition-name` have zero hits, confirming shared-element motion is genuinely new. The target doc compresses all of this to "the extension already has all the Material 3 colour roles it needs." That is the central simplicity fact of the map and it is absent. Add one short inventory of what is reused versus the few genuinely new pieces (a couple of tokens, one motion helper, sync storage).

### Nit — Point 6 is not a stress-test point
Affected scope: line 25.

"The first report does not address it" is not a risk. The translation sheet is about UI tokens; it has no reason to address a sync-agreement checkbox. The capability audit already resolves the item as satisfied. Keeping this in the list adds noise and hides the real conflicts.

### Nit — The test-strategy gap is identified but not specified
Affected scope: line 27.

Correct to flag, but the smallest useful checks can be stated now: assertions for the token/role mapping the sheet already lists, one responsive-breakpoint check per ported surface, one reduced-motion assertion per new animation, and unit tests for deterministic IDs and sync diff logic. Leaving it as an open question hands the next reader another unresolved item.
