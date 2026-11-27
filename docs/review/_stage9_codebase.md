# Codebase-details review — `docs/research/app-parity-findings.md` (lines 1–26)

Mode: REVIEW. Yardstick: Implementation Readiness Standard. I checked the target against its two cited reports, ADR 0001, ADR 0013, `CALENDAR_SYNC_AGREEMENT.md`, and the extension/app source cited below.

## Findings

### 1. Severity: Major — Affected scope: line 20, "The reports disagree about which reference wins."

No such disagreement exists in the cited reports. `app-style-translation-sheet.md` §6.5 says "Port roles, not screenshot literals." ADR `0001-translate-app-ui-into-extension-tokens.md:14` says fidelity is judged against the app's current UI through the token translation sheet, not against a screenshot alone. `extension-capability-audit.md` takes no competing position on reference priority. The target presents a closed question as open, so a fresh implementer is invited to invent a priority rule or ask for one.

A real drift problem does exist, but for a different reason: the app tree in `/home/lavan/Documents/projects/retop-app` is heavily modified, ADR 0013 is untracked, and `docs/CALENDAR_SYNC_AGREEMENT.md` is modified. The target never says which app files drift from which decision, so the statement cannot be acted on.

### 2. Severity: Major — Affected scope: line 22, "Firefox is supported by the extension but does not support the View Transitions API, so a second motion path is needed."

This overstates the source it summarises. `extension-capability-audit.md:19` scopes the gap to the declared baseline: `strict_min_version: 142.0` in `manifest.json:93` and `manifest.firefox.json:102`. Same-document View Transitions (`document.startViewTransition()`, `view-transition-name`) shipped in Firefox 144 and became Baseline newly available in October 2025. The blanket claim is false for Firefox 144 and later; a fresh reader would conclude every Firefox build needs the fallback. The supportable statement is that the declared minimum Firefox (142) lacks the API, so the fallback is required for that baseline only. The repo confirms only that no shared-element code exists today (`startViewTransition` and `::view-transition` have zero hits in `src/`); it says nothing about browser support.

### 3. Severity: Major — Affected scope: lines 18–26 as a whole, and line 26's own admission that "Neither report proposes a test strategy..."

If this file is the artifact meant to drive implementation of map #18, it fails the Implementation Readiness Standard. It has no repository-relative file boundary, no `Create`/`Modify`/`Delete` marking, no actionable steps, no phase ordering, and no test cases. The "Points that need stress-testing" section lists seven unresolved questions — reference priority, non-portable Compose details, Firefox fallback, popup behaviour, brief-card fallbacks, the stale agreement item, and test strategy — and leaves all seven to the implementer. The zero-decision rule requires those choices to be settled in the plan, not enumerated as open items. The file never labels itself as a non-implementation-ready research summary, so I flag this once rather than per item; the orchestrator needs to state explicitly whether this is only a findings document.

### 4. Severity: Nit — Affected scope: line 12, "The extension already has all the Material 3 colour roles it needs."

Overstates the source. `app-style-translation-sheet.md` §1 lists four colour gaps: no token for `Color.Transparent`, no named alpha tokens (it prescribes `color-mix()`), no equivalent for `surfaceTint = Transparent`, and `LocalAttendanceColorRoles` mapped only approximately. The next sentence in the target mentions alpha tints, but a fresh reader can still conclude complete coverage. The accurate claim is that the standard M3 roles map directly; transparent, alpha, tint and attendance cases need new CSS values.

### 5. Severity: Nit — Affected scope: line 16, "Four app ideas have no stored form in the extension yet."

Accurate about persistence, but it hides reuse candidates already present in the codebase. `extension-capability-audit.md` §4 records an unused `CustomCalendarEvent` type (`src/store/slices/calendarSlice.ts:23-31`), adjacent time-block merging for ICS (`src/utils/ical-export.ts:249-303`), read-side day-order overrides (`ical-export.ts:69-133`, `timetable-slots.ts:456-492`), and `src/utils/semesterContinuity.ts:1-5`. Someone reading only the summary will likely rebuild these rather than extend them. This is a library-reuse omission, not a contradiction.

### 6. Severity: Nit — Affected scope: line 24, "The Live Brief Card needs seven states. Several depend on data the extension does not have."

The count is correct: `LiveBriefState` in retop-app `android/app/src/main/java/com/kd/retop/ui/dashboard/AcademicPriorityResolver.kt:19-123` defines OngoingClass, AssignmentDueToday, UpcomingClass, UpcomingExam, FutureAssignment, Holiday and AllClear. The extension has no `LiveBriefState`, `inClassQuiz`, `isRescheduled` or `occurrenceDateIso` (zero hits under `src/`). The problem is provenance and detail: neither cited report states the seven states, and the target names none of them, none of the missing fields, and none of the unsettled fallbacks. A fresh reader has to open the app source to find them.

## Claims checked and found accurate

- Lines 5–8: slice list, phone/tablet and reduced-motion constraints match ADR 0001:5.
- Line 12: crossfades only, no shared-element code — `src/utils/motion.ts:3-9`; no View Transition usage in `src/`.
- Line 14: current `calendar.events` scope and primary-calendar writes match `manifest.json:9-12` and `src/utils/google-calendar.ts:18-21`; IDs are server-assigned (`google-calendar.ts:501-557`, no `id` in the POST body). Target design matches ADR 0013 and agreement §§1–2a.
- Line 21: wallpaper, haptics and native shared-element transitions are unavailable per ADR 0001:5 and capability audit §1.
- Line 23: `src/pages/calendar.tsx:623` uses a `title=` tooltip; no popup or drag-dismiss exists in `src/`. App side has `CalendarTileConnect.kt` and `CalendarPopupDismissTest.kt`.
- Line 25: capability audit §5 identifies agreement:88 as stale; the style translation sheet does not address it.
- Line 26: neither cited report contains a test strategy for fidelity, breakpoints or sync rewrite.

Not checked: visual fidelity against `p1-home.png`, and browser support outside the documented 142.0 baseline (Firefox 144 support taken from web.dev, Chrome for Developers and MDN, not from repo evidence).
