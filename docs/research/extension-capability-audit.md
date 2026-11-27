# Extension capability audit — theming, motion and calendar sync

Read-only audit for the Wayfinder map [lavan8t/retop#18](https://github.com/lavan8t/retop/issues/18), ticket [#20](https://github.com/lavan8t/retop/issues/20). All citations are in `/home/lavan/Documents/projects/retop` unless noted.

## 1. Theming: what exists today

`AppSettings.themeMode` is `'dark' | 'light' | 'amoled' | 'auto'` (`src/utils/settings-store.ts:35`), default `dark` (`:65`). `applyTheme()` resolves `auto` through `matchMedia('(prefers-color-scheme: dark)')` and folds `pureBlack` into `amoled` (`:186-201`). It writes `data-theme` onto `#retop-root` and `document.documentElement` (the latter for the underlying VTOP page, mirrored early at `:207-218`). A separate `vtopThemeMode` (`same|dark|light|amoled|none`) controls only the host page (`:36`, `:207-214`). OS scheme flips re-apply at `:544-553`.

A full M3 `Scheme*` from `@material/material-color-utilities` is generated from one seed accent (`:100-126`, `:228-231`) with nine schemes and six preset accents (`:90-98`). All `--md-sys-color-*` roles, plus custom success/warning/info and `--att-*`/`--color-*` roles, are written as inline properties onto `#retop-root`, `offline-root` and `documentElement` (`:288-335`, `:337-348`, `:350-370`, `:387-399`).

Semantic roles are aliases, not palettes: `src/styles/tokens.css:1-62` maps `--bg-*`, `--text-*`, `--border-*`, `--accent-base` and card colours from `--md-sys-color-*`; `src/input.css:245-333` derives the same roles plus `color-mix()` hover/active states; `:388-420` adds theme-specific surface tints. M3E and Material Web token files only align the type scale; colours stay single-sourced (`src/styles/m3e-tokens.css:1-25`, `material-web-tokens.css:1-26`). CSS is injected into the shadow root as a `<link>` or adopted stylesheet (`src/utils/bridge.ts:203-211`, `:230-263`), so custom properties inherit into M3E shadow roots.

**Wallpaper/Monet is not possible.** No web or extension API exposes wallpaper seed colours; tonal palettes come from fixed preset hexes (`settings-store.ts:128-152`). Only `prefers-color-scheme` is observable.

## 2. Motion and shared-element transitions

Existing helpers: `PAGE_CROSSFADE`, `HOME_ITEM`, `POPUP_OPEN`, `FADE_IN_150`, `FADE_OUT_150`, `SHEET_UP`, `SHEET_DOWN` (`src/utils/motion.ts:3-9`), backed by keyframes in `src/input.css:32-215` and `press-spring` at `:217-224`. Durations and easings are tokens scaled by `--anim-scale` (`input.css:8-30`), set from `animationScale` (`settings-store.ts:376-385`). Reduced motion is a global kill-switch (`input.css:64-79`); no per-use guard is needed. The `spring` constant in `src/pages/calendar.tsx:36` is unused.

No shared-element transition exists: `startViewTransition` and `::view-transition` have zero hits. Usable without new permissions: same-document View Transitions (`document.startViewTransition`, `view-transition-name`, `::view-transition-group/old/new`), FLIP via `getBoundingClientRect()` plus Web Animations `element.animate()`, and `matchMedia('(prefers-reduced-motion: reduce)')`. Shadow-DOM caveat: M3E components are light-DOM hosts, so name the hosts (or assign names inside the shadow tree) and put transition CSS at document level, not only in the adopted sheet. Chrome/Edge support View Transitions; the manifest's Firefox baseline `strict_min_version: 142.0` (`manifest.json:93`) does not, so FLIP is the portable fallback. No native haptics or OS motion tokens.

## 3. Google Calendar: current scope versus dedicated one-way sync

Today: single scope `https://www.googleapis.com/auth/calendar.events` (`manifest.json:9-12`, `manifest.firefox.json:13-18`, `src/utils/google-calendar.ts:18-19`), `chrome.identity.getAuthToken` in the MV3 service worker (`src/background.ts:94-134`), events written to `calendars/primary/events` (`google-calendar.ts:20-21`). Personal accounts only; VIT domains rejected (`background.ts:317-331`). Drafts cover classes, exams and academic days (`:293-390`); server-assigned IDs go into `ext_google_calendar_event_ids` (`:27`, `:465-485`); payload deliberately has no `extendedProperties` (`:489-499`, asserted in `src/utils/__tests__/googleCalendarSync.test.ts:249`).

Target from `/home/lavan/Documents/projects/retop-app/docs/CALENDAR_SYNC_AGREEMENT.md` and ADR 0013, all currently absent:

- Scope `https://www.googleapis.com/auth/calendar` and re-consent on reconnect (agreement `:9`); `calendarList` discovery and `POST /calendars` (`:10`). The `www.googleapis.com` host permission already exists (`manifest.json:25`).
- Dedicated calendar `Retop (<regNo>)`, description `retop-regno:<regNo>`, `Asia/Kolkata`, reused by metadata lookup (agreement `:7-8`); deterministic IDs `retop` + first 40 hex chars of SHA-256(`regNo|<id>`) with 409 treated as PATCH (`:16-20`, `:75`).
- A storage scope keyed by `regNo` plus signed-in email (`:8`, `:77`). The extension keys only by email (`GCAL_ACCOUNT_KEY`, `background.ts:285-287`) with global id/hash keys (`google-calendar.ts:27-30`).
- Authoritative one-way reconciliation: `extendedProperties.private` `{retopManaged, retopEventId, hash}`, diff/delete rogue events scoped to the calendar id, event discovery beyond the current cap (ADR 0013 `:19`, agreement `:74-77`). `MAX_EVENTS_PER_SYNC = 250` and one-call-per-op (`google-calendar.ts:23`, `:456-463`, `:529-560`) have no listing pass.
- `syncAnchorDate` persisted per scope, no backfill (ADR 0013 `:18`, `:20`), plus one-time legacy primary cleanup (agreement `:22-25`). Neither exists.

## 4. Data-model gaps versus app concepts

- **App Event / Quiz Placement:** only a declared, unused `CustomCalendarEvent` with `type: 'quiz'|'assessment'|'event'|'task'|'note'`, date/time/venue/description (`src/store/slices/calendarSlice.ts:23-31`); no state field, persistence, course link, `placement` or `boundClassOccurrenceKey`. Synced drafts explicitly exclude custom events (`google-calendar.ts:293`; agreement `:60`).
- **Merged Class Slot:** only adjacent time-block merging for ICS export (`src/utils/ical-export.ts:249-303`) and adjacent calendar-row merging (`src/pages/calendar.tsx:38-172`). No quiz absorbing a class occurrence or upgraded reminder.
- **Class Override:** only read-side day-order overrides from academic-calendar text (`ical-export.ts:69-133`, `timetable-slots.ts:456-492`). No user-authored single-occurrence reschedule model.
- **Timeline Continuity:** a read-only semester-continuity/FAT helper exists (`src/utils/semesterContinuity.ts:1-5`, `:292`) but no current+next enrolled-semester projection into sync.
- **Calendar Selection:** semester and class-group selection only (`calendarSlice.ts:33-65`, `:86-111`, `:113-280`); no peer-calendar selection concept.
- **Academic leave:** no leave model (only unrelated `LateHourStatusEntry`, `src/types/vtop.ts:478-488`).

## 5. Unchecked agreement item

`/home/lavan/Documents/projects/retop-app/docs/CALENDAR_SYNC_AGREEMENT.md:88` — "[ ] Extension implements the same description and keeps its own ID namespace" — is stale. The extension already emits `Slot/Type/Faculty/Code/LTPJC` in order (`google-calendar.ts:315-323`) and uses `ext_*` keys (`:27-30`). The hard extension gaps are in ADR 0013, not this agreement.

## 6. Constraints and risks per slice

- **Theming:** shading roles exist; fidelity risk only. No wallpaper seed, no native radii token (`m3e-tokens.css:12-15`).
- **Motion:** M3E shadow internals cannot be transitioned individually from outside; View Transitions are unavailable on the Firefox baseline; the reduced-motion kill-switch neutralises new CSS animations by default.
- **Calendar sync:** OAuth re-consent is unavoidable; the token flow is non-interactive (`background.ts:107-113`) with a placeholder client id (`manifest.json:10`), so reconnect must request the broader scope. Resetting the id map would duplicate events without deterministic IDs.
- **Data model / timeline:** four app concepts have no persisted representation, so reclaiming them requires new storage and schema, not just UI porting.
