# Pending search-menu fix — verification report

Date: 2026-11-28. Scope: uncommitted changes in `src/components/layout/TopBarSearch.tsx`,
`src/pages/app.tsx`, `src/utils/legacyNav.ts` (new), `src/utils/__tests__/legacyNav.test.ts` (new).
Read-only check; nothing edited or committed.

## What the fix does

**Bug:** Shift+Enter on a search result (e.g. "Leave Request", URL ending in `/1`) made
`findLegacyTarget` match the VTOP Academics collapse anchor `href="#MG1"`, because the
old code did `dataUrl.includes(urlEnd)` with `urlEnd = "1"`. Clicking it toggled the
Academics menu instead of opening the requested page.

**Changes:**

- `src/utils/legacyNav.ts` (new): extracts the old inline `findLegacyTarget` from
  `app.tsx` and hardens it. It excludes retop-owned nodes, Bootstrap collapse/dropdown
  toggles (`data-bs-toggle`, `href="#..."` with no action attribute, `.accordion-button`)
  and container elements with nested links; it ignores numeric trailing URL segments
  (`hasMeaningfulUrlEnd` requires length >= 4 and non-numeric); it adds tiered matching
  (exact URL, meaningful trailing segment, exact text/synonym, attribute synonym, partial
  text). The old `li` selector was removed (action-bearing `<li>` still matches via
  `[onclick]`/`[data-url]`). Accepts an injectable `doc` for tests.
- `src/pages/app.tsx`: imports the helper; adds `!isOmniboxOpenRef.current` to the global
  key handler so native hotkeys are suppressed while the omnibox is open; and fixes the
  teardown to `window.removeEventListener('keydown', handleKeys, true)` — the original
  omitted the capture flag and therefore never removed the capture-phase listener.
- `src/components/layout/TopBarSearch.tsx`: `useDeferredValue(query)` removed so the
  keydown handler sees current results synchronously; Enter/Shift+Enter, arrows and
  Escape now `preventDefault()` + `stopPropagation()`; Enter uses
  `searchResults[selectedIndex] ?? searchResults[0]` with a null guard; focus effect
  prefers the desktop input at >= 1024px and only focuses the mobile input when visible
  (`offsetParent !== null`).

## Test results

- `bun test src/utils/__tests__/legacyNav.test.ts src/components/layout/__tests__/topBarSearchShift.test.tsx src/utils/__tests__/keyboard.test.ts` -> **19 pass, 0 fail** (51 assertions). The legacyNav tests explicitly cover the `#MG1` / `/1` regression, accordion toggles and `onclick` links.
- `bun run lt` (TypeScript `--noEmit`) -> **clean, no errors**.
- Full `bun test` -> 427 pass, 1 fail. The single failure is
  `src/components/timetable/__tests__/timetableWeekDays.test.tsx` ("re-tapping the
  selected day leaves exactly one selected button"). It also fails in isolation and
  does not import any changed file, so it is pre-existing/unrelated, not a regression
  from this fix.

## Leak and duplicate-navigation check

- `legacyNav.ts` is a pure query function: no event listeners, no timers, no global state.
- `app.tsx` has exactly one `addEventListener('keydown', handleKeys, true)`; the new
  removal passes the matching `true`, so this change **fixes** an existing listener leak
  rather than introducing one. All other keydown listeners in the repo (TopBar,
  QuickLinksMenu, profile-menu, offline, OfficialResourcesMenu) are unchanged and have
  matching add/remove pairs. TopBarSearch's listener cleanup also matches.
- `navigateLegacy` has one call site (`app.tsx:931`); its retry chain is single, stops on
  first successful target, and the `retop-execute-legacy` event has one handler in
  `src/injected.ts`. No duplicate legacy navigation introduced.
- Residual (pre-existing): the `navigateLegacy` retry `setTimeout` chain is not cancelled
  on unmount/UI restore; a click interrupted by teardown can still log a late warning.

## Blocking issues

None. Non-blocking notes: removing `useDeferredValue` makes search filtering synchronous
(a small typing-performance tradeoff, likely deliberate for deterministic tests); the new
focus check relies on `offsetParent !== null`, which can be null for `position: fixed`
inputs — the fallback still focuses the desktop input, so a quick manual mobile check is
advisable.

## Verdict

**Safe to commit.** Targeted tests and typecheck are green, the listener leak is fixed,
no duplicate navigation path was added, and the only full-suite failure is unrelated and
pre-existing.
