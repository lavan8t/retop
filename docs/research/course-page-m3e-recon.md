# Course Page M3E recon (read-only)

## 1. Custom / div-heavy UI inventory (candidate M3E tags)

All line refs are in `src/pages/course-page.tsx` unless noted.

**`m3e-card`** (surface containers with label + value): stat tiles Faculty/Schedule/Attendance/Assignments/Final Grade `228-305` (each at `231`, `242`, `256`, `276`, `296`); Assessments `311-346`; Upcoming Classes `350-396`; curriculum rows `409-432`; `WhatIfGradeCalculator.tsx:151` outer card, `:164` internal-marks row, `:175` FAT card, `:215` dashed callout, `:223-250` result card.

**`m3e-list` + `m3e-list-item` / `m3e-list-option` / `m3e-list-action`**: course-selector listbox `161-204` (options are hand-rolled `SelectableRow` at `174-200`); assessments rows `317-345`; upcoming-class rows `363-395`; curriculum list `407-434`; outcomes `444-456`; syllabus topics `<ul>/<li>` `488-497`; books `511-520`; material rows `642-698` (checkbox + icon + title/metadata); `WhatIfGradeCalculator.tsx:231-247` pass/fail rows.

**`m3e-button` / `m3e-button-group` (connected/toggle)**: sort toggle `547-555`; Select all / Download all / Download selected `559-587`; course-title trigger `142-159`; `WhatIfGradeCalculator.tsx` has no CTA button (skip).

**`m3e-icon-button` + `m3e-tooltip`**: clear search `538-545`; syllabus download `424-431`; sort icon `553`; `M3eIconAction` (`src/components/attendance/M3eIconAction.tsx:8-35`) already wraps this correctly.

**`m3e-chip` / `m3e-badge` / `m3e-chip-set`**: code/type/credits/class pills `207-220`; Assigned Faculty badge `621-625`; subject chips `628-639`; `MOD n` `681-686`; blooms tag `482-486`; "Total Slots Left" `355-361`; "Out of 100" `WhatIfGradeCalculator.tsx:186-188`. `m3e-checkbox` is already used correctly (`M3eCheckbox` at `589-593`, `663-675`) — keep.

**`m3e-form-field` + `m3e-select`**: the hand-rolled dropdown at `133-205` (trigger + listbox + blur handling) maps cleanly to the `SemesterDropdown`/`Dropdown` pattern; search input `531-537` can sit in `m3e-form-field`.

**Not present / do not add**: no `m3e-tabs` on this page. `m3e-divider` is **not** registered in `src/m3e-direct.ts` or `src/m3e-inject.ts` and is not declared in `src/types/m3e.d.ts` — keep the CSS border at `615` or use spacing instead. `m3e-linear-progress-indicator` *is* registered (`m3e.d.ts:64`) but there is no determinate progress to show; use `m3e-circular-progress-indicator` only if the loading block `600-606` needs a spinner (optional).

## 2. Exact M3E pattern to copy

Registration is **already global**: `DashboardApp` calls `void ensureM3eComponents()` (`src/pages/app.tsx:133-138`); standalone/offline uses `import './m3e-direct'` (`src/offline.tsx:29`). `ContentRouter` renders inside that shell, so no per-page registration is needed. `ensureM3eComponents()` (`src/utils/m3e.ts:14-40`) asks the background to inject `m3e-inject.js` into the MAIN world; registration modules are listed in `src/m3e-inject.ts:13-36` and mirrored in `src/m3e-direct.ts:6-29`.

Wrapping: tags are aliased as `any` constants in `src/components/attendance/m3eTags.ts:7-39` (e.g. `export const M3eCard: any = 'm3e-card';`) so React renders the literal custom tag and type mismatches stay in one file. JSX typing is the loose `M3eAttrs` map in `src/types/m3e.d.ts:3-25` (any `on*` handler allowed). Minimal snippet from `src/components/home/FilterChips.tsx:18-39`:

```tsx
import { M3eButton, M3eButtonGroup } from '../attendance/m3eTags';
<M3eButtonGroup variant="connected" size="small" aria-label="Event filter">
  {OPTIONS.map(({ label, value }) => (
    <M3eButton key={value} toggle value={value}
      selected={eventFilter === value}
      onClick={(e: React.MouseEvent) => { e.stopPropagation(); setEventFilter(value); }}>
      {label}
    </M3eButton>
  ))}
</M3eButtonGroup>
```

Events use native-style `onChange={(e: any) => e.target.value/checked}` (`src/components/ui/Dropdown.tsx:56-60`, `src/components/MaterialSwitch.tsx:17-22`); dialogs use `onClosed`/returnValue (`src/components/ui/AlertDialog.tsx:159-180`). Styling is done with `--m3e-*` CSS custom properties set on the host via `style={{...} as React.CSSProperties}` (see `src/components/marks/MarksCourseCard.tsx:12-50`, `src/components/home/m3eListStyles.ts:4-28`). Slots: `slot="headline"`, `slot="supporting-text"`, `slot="trailing"`, `slot="label"`, `slot="header"`, `slot="actions"`.

## 3. Semester state and data flow

`CoursePage` receives `selectedSem` as a **prop only** (`src/pages/course-page.tsx:50-51`); `setSelectedSem` is declared but never destructured/used (`57-65`), and there is no course-page-local semester selector. `ContentRouter.tsx:117-131` passes `selectedSem={dataState.cpSelectedSem}`, `setSelectedSem={dataState.setCpSelectedSem}`, plus `cpOptions`/`cpSelectedCourseId` from `useAppStore()` and `cpSemesters`/`cpSelectedSem` from `useDataStore()` (`ContentRouter.tsx:34-35`, whole-store subscriptions).

Top nav writes state: `TopBar.tsx:206-211` `handleCoursePageSemChange` sets `cpSelectedSem`, clears `cpSelectedCourseId` and `cpOptions`; rendered at `:396-401` (desktop) and `:620-627` (mobile) using `SemesterDropdown` (`src/components/ui/Dropdown.tsx:104-125`). The backing keys live in `src/store/slices/timetableSlice.ts:26-29,126-129`: `cpSelectedSem`, `cpSemesters` (+ setters), alongside `ttSelectedSem`/`ttSemesters`.

`useCoursePageData` (`src/hooks/useCoursePage.ts:39-48`) takes `selectedSem` as an argument and subscribes to `useDataStore()` keys at `:58-68`: `ttCourses`, `attendance`, `assignments`, `ttSemesters`, `ttSelectedSem`, `calGridData`, `detailedAttendance`, `setCpSelectedSem`, `setCpSemesters`. Watched effects: `:71-73` copies `ttSemesters` → `cpSemesters` (non-AP only); `:75-86` revalidates selected option against `isSameSemester(o.semester, selectedSem)`; `:88-170` fetches options (AP: `parseApSemesters` → `setCpSemesters`, possibly `setCpSelectedSem`, then `getApCourseOptions`; non-AP: `getCoursePage()`/fragment fallback → `parseCoursePage`); `:172-243` fetches details keyed on `[selectedOptionId, selectedSem, cpOptions]` plus `retop-refresh-coursepage`; `:247-285` marks/grades by `selectedSem`; `:287-366` upcoming classes require `isSameSemester(selectedSem, ttSelectedSem)`. So if top-nav changes don't propagate, the only read point is the `selectedSem` prop into this hook; the hook never reads `cpSelectedSem` itself. (Other agent owns the fix.)

## 4. Risks

- **Styling**: current UI uses `--bg-*`, `--accent-base`, `--border-dim`; M3E renders inside shadow DOM, so colour/shape must move to `--m3e-*`/`--md-sys-*` tokens on the host. `src/styles/m3e-tokens.css` defines the system tokens; `--md-sys-color-error` already used at `course-page.tsx:263`.
- **Events**: keep `e.stopPropagation()` on checkbox inside clickable material row (`course-page.tsx:665`) once rows become `m3e-list-action`; `m3e-select` owns its overlay (`Dropdown.tsx:21-22`), so don't reintroduce portals/keydown handling.
- **Shadow DOM / ids**: `m3e-tooltip for={id}` needs a stable id from `useId()` (`M3eIconAction.tsx:21-33`). jsdom tests can only query light-DOM children of these tags.
- **Tests**: no test asserts `course-page.tsx` source today (only parser tests `coursePageAp.test.ts`, `coursePageModules.test.ts`). `src/components/ui/__tests__/m3eWrappers.test.ts:196-247` enforces that every used tag is aliased in `m3eTags.ts`, registered in both inject files, and declared in `m3e.d.ts` — that's already true for every tag recommended above. Adding `m3e-divider` would break that invariant.
- **Behaviour**: `handleDownload`/`downloadMaterials` depend on `selectedSem`, `readSessionFactsFromDocument()`, and chrome messaging (`useCoursePage.ts:368-433`) — leave the hook untouched while swapping markup.

## 5. Smallest edit sequence

1. Add `import { M3eButton, M3eButtonGroup, M3eIconButton, M3eCard, M3eList, M3eListItem, M3eChip, M3eBadge, M3eFormField } from '../components/attendance/m3eTags'` in `course-page.tsx` and mirror in `WhatIfGradeCalculator.tsx`; keep existing `M3eCheckbox`.
2. Swap leaf controls first: pills → `M3eChip`/`M3eBadge`, sort/select/download buttons → `M3eButton` (+ connected group), clear/syllabus icons → `M3eIconAction`, search input → `m3e-form-field` with native input.
3. Swap repeated containers to `M3eCard` + `M3eList`/`M3eListItem` with `slot=` children and `--m3e-*` token objects copied from `MarksCourseCard.tsx`/`m3eListStyles.ts`; preserve click handlers and checkbox `stopPropagation`.
4. Replace the custom course-selector listbox with `M3eFormField`/`M3eSelect` (Dropdown.tsx pattern) or `M3eSelectionList`/`M3eListOption`, wiring to `setSelectedOptionId`.
5. Apply the same leaf/card swaps to `WhatIfGradeCalculator.tsx`; leave `useCoursePage.ts` and all download logic unchanged.
6. Run `bun test` (at least `m3eWrappers.test.ts`, `homeM3eLists.test.tsx`, course-page parser tests). Add one small render assertion only if a new branch/behavior is introduced.

Skipped: no separate registration change, no new dependency, no tabs/divider/progress component. Risk: M3E tokens must replace app-specific colours or the page will look unstyled; existing parser tests won't catch markup regressions.
