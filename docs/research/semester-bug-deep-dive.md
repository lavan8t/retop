# Course Page semester switch — deep dive (read-only investigation)

**Bottom line:** the dropdown event, both stores and `ContentRouter` all propagate the new id
correctly. The real break is `TopBar.handleCoursePageSemChange` calling `setCpOptions([])`
(`src/components/layout/TopBar.tsx:210`). `cpOptions` is **not** a one-semester cache: the
Course Page Consolidated dropdown is one list containing **all semesters**, and every consumer
filters it with `isSameSemester` (`useCoursePage.ts:77-79`, `course-page.tsx:229-232`). Clearing
it destroys the only list that holds past-semester courses. The previous fix (`2689c96`) made
the *refetch* semester-scoped (`getCoursePage(selectedSem)` + per-semester cache key), which
cannot restore the all-semester list when VTOP ignores/does not accept that parameter, and it
left the semester-agnostic fragment fallback in place. Result: the dropdown label changes,
but there are no courses for the new semester (or old ones get relabelled from the timetable).

Scratch reproductions (in `/tmp/opencode`, repo untouched):

- `e2e-sem.test.tsx` — real `TopBar` + `ContentRouter` + `CoursePage`, network returns a
  semester-specific option per `semesterSubId`: switch works. So the React/store chain is fine.
- `e2e-realistic.test.tsx` — same UI, but the consolidated endpoint returns the current
  semester's options regardless of `semesterSubId` (as the native VTOP page behaves): after the
  switch, store is `cpSelectedSem=VL20262702`, `cpOptions` still tagged `VL20262701`,
  `cpSelectedCourseId=''`, and the page renders **"No courses found for this semester"**.
- `e2e-keep-options.test.tsx` — same all-semester HTML, but only setting `cpSelectedSem` and
  clearing the selection (i.e. **not** clearing `cpOptions`): the page immediately shows
  `CSE2002 / New Course`. This is the minimal behavioural proof of the root cause.

---

## 1. Dropdown event → handler (works)

- `src/components/ui/Dropdown.tsx:56-60`: `handleChange` reads `e.target.value` (a string),
  matches it against `normalizedOptions` with `String(o.id) === next`, then calls
  `onChange(match.id)`.
- `Dropdown.tsx:82-99`: `M3eSelect value={String(activeId)} onChange={handleChange}` and
  `M3eOption value={String(opt.id)}`.
- `Dropdown.tsx:104-125`: `SemesterDropdown` maps `Semester.id` → option `id`, passes
  `selectedId` / `onChange` straight through.
- `TopBar.tsx:396-400` (desktop) and `TopBar.tsx:619-628` (mobile sheet) bind
  `selectedId={cpSelectedSem}` and `onChange={handleCoursePageSemChange}`.
- `TopBar.tsx:206-211`: handler writes `setCpSelectedSem(sem)`, `setCpSelectedCourseId('')`,
  `setCpOptions([])`.
- Custom-element event semantics: `node_modules/@m3e/web/dist/select.js:333` and `:690`
  dispatch a bubbling native `change`; React 19 registers native `change` for `onChange`
  (`node_modules/react-dom/cjs/react-dom-client.development.js:27417`). Scratch test 1 fired a
  real `change` on `m3e-select` and observed `cpSelectedSem` update → **the change event fires
  with the new id, and the selector is bound to the correct key**. No fix needed here.

## 2. Store keys (no duplicate `cpSelectedSem`)

- `TopBar.tsx:14-15` imports both stores. The `useAppStore()` destructure
  (`TopBar.tsx:131-154`) contains `cpOptions`, `setCpOptions`, `cpSelectedCourseId`,
  `setCpSelectedCourseId`, **no `cpSelectedSem`**. `cpSelectedSem`/`setCpSelectedSem`/
  `cpSemesters` come from `useDataStore()` (`TopBar.tsx:155-187`, specifically `:167-170`).
- `appStore.ts:34-39` and `:111-116`: appStore owns `cpOptions`, `cpSearchTerm`,
  `cpSelectedCourseId` only.
- `timetableSlice.ts:26-29` and `:126-129`: dataStore owns `cpSelectedSem`, `cpSemesters`.
- `ContentRouter.tsx:117-131` passes `cpOptions` from `appState` (`:122`), `selectedSem` from
  `dataState` (`:126`), `selectedOptionId` from `appState` (`:128`) — consistent with TopBar's
  writes. **Hypothesis of two competing `cpSelectedSem` keys is false.**
- Secondary: `dashboardSlice.ts:435` and `:609` overwrite `cpSelectedSem` with `ttDefault`
  on every full sync (can snap the user's choice back after a background sync).
- Dead code: `app.tsx:195-196` destructures `cpSelectedSem`/`setCpSelectedSem` and never uses
  them; `TopBar.tsx:138-141` destructures `cpOptions`, `setCpOptions`, `cpSearchTerm`,
  `setCpSearchTerm` and only uses `setCpOptions` at `:210`.

## 3. ContentRouter re-render / memoization (works)

- `ContentRouter.tsx:34-35`: `const appState = useAppStore(); const dataState = useDataStore();`
  — whole-store subscriptions, so a `cpSelectedSem` write re-renders it.
- `ContentRouter.tsx:117-131` creates `<CoursePage selectedSem={dataState.cpSelectedSem} .../>`.
- `course-page.tsx:136`: plain function export, **no `React.memo`**; props destructured at
  `:136-144`; `selectedSem` forwarded into `useCoursePageData` at `:171-180` (argument order
  `network, cpOptions, setCpOptions, selectedSem, selectedOptionId, ...` at `:171-179`).
- Scratch tests 1 and 2 prove the new prop reaches the hook and re-renders the visible title.
  `<div key={currentView}>` in `app.tsx:1041` does not change on semester change, so it does
  not remount/reset anything.

## 4. Every effect in `useCoursePage.ts`

| Lines | What it does | Verdict |
|---|---|---|
| `:71-73` | non-AP: copies `ttSemesters` into `cpSemesters` | fine |
| `:75-84` | revalidates `selectedOptionId` with `isSameSemester`; previous fix now clears to `''` when no match | fine, but only works if `cpOptions` still contains the new sem |
| `:86-170` | options fetch. `fallbackFromTimetable` `:89-108` with guards `if (cpOptions.length > 0) return` (`:91`) and `if (!isSameSemester(ttSelectedSem, sem)) return` (`:93`, added by 2689c96). AP branch `:111-134`; non-AP `:135-157` | **root-cause area**: refetch is triggered on `selectedSem` while `cpOptions` was cleared; on AP, empty results/failures call `fallbackFromTimetable(effectiveSem)` (`:128`, `:131`) which **fabricates options from current-semester `ttCourses` and stamps them with the new semester** (`:95-103`, especially `:99` `:105`) |
| `:139-143` | fragment fallback `fetchFragment('academics/CoursePageConsolidated/CoursePage')` with **no semester data** | **dead/wrong**: can overwrite the all-semester list with a partial/current-semester list |
| `:172-243` | details fetch, deps `[selectedOptionId, selectedSem, cpOptions]`; AP cascade `:185-209`; non-AP `fetchFragment(getCourseDetail, { semester: opt.semester, ... })` `:210-225`; refresh listener `:235-242` | no `setData(null)` on change → old syllabus/materials stay until the new fetch resolves |
| `:245` | `currentOption = cpOptions.find(o => o.classId === selectedOptionId)` | **no semester filter** — can match an old-semester option if selection is stale |
| `:247-285` | marks/grades by `selectedSem`; `if (marks) setCourseMarks(marks)` (`:263`), `if (grade) setCourseGrade(grade)` (`:276`) | **stale**: never clears old-semester marks/grades when the new semester has none |
| `:287-366` | upcoming classes; nulls unless `isSameSemester(selectedSem, ttSelectedSem)` | correct |
| `:445-451`,`:486-494` | timetable/attendance/assignments matched by code only | secondary stale-data source (not semester-scoped) |

## 5. `network.ts` cache / fragment

- `network.ts:1079-1107`: previous fix added optional `semesterSubId`, cache key
  `course_page_${semesterSubId}` (`:1080-1082`) and `body.append('semesterSubId', ...)` (`:1090`).
  VTOP's Course Page Consolidated page is a **single all-semester dropdown**; each option
  carries `data-semestr` (`parsers/course-page.ts:133,150`). Splitting the cache per semester
  and posting a filter param can store/replay partial HTML under a new-semester key.
- `fetchWithCache` `network.ts:526-682` serves cached data for ~1 day (`:593-608`); once a
  partial list is cached under `course_page_<newSem>`, it is reused for a day.
- `fetchFragment` `network.ts:1154-1182` has no cache and the options call passes no semester
  (`useCoursePage.ts:139-143`).
- External corroboration: the native VTOP course dropdown contains every course of every
  semester (independent `vtop-course-filter` extension README and `content.js:parseOptions`
  group options by the semester string in the option text); the sibling Android client also
  calls `getCoursePageOptions` with **no** semester parameter
  (`retop-app/.../VtopCoursePageApi.kt:125-137`), only AP's `getCourseForCoursePage` takes
  `semSubId` (`:141-155`). So `semesterSubId` on the Vellore consolidated endpoint is not a
  reliable semester switch.

## 6. Second course-page component/route

- Only `ContentRouter.tsx:10` imports `CoursePage`; `ContentRouter.tsx:117` is the only
  `case 'coursePage'`. No `course-page-ap` page component exists (AP parsing lives in
  `parsers/course-page-ap.ts` and the hook's AP branch). `standalone.tsx` and `offline.tsx`
  mount the same `DashboardApp`. **No competing visible component.**

## 7. Stale `selectedOptionId`

- TopBar clears it (`TopBar.tsx:208`) and the hook revalidates (`useCoursePage.ts:75-84`), so
  it cannot by itself keep old courses shown in the normal path. But `currentOption`
  (`:245`) is not semester-filtered, and `data`/`courseMarks`/`courseGrade` are never cleared
  when the semester changes, so *derived UI* can linger. Fix defensively.

---

## Smallest complete fix

### A. `src/components/layout/TopBar.tsx`

Replace `:206-211` with:

```ts
  const handleCoursePageSemChange = (sem: string) => {
    setCpSelectedSem(sem);
    setCpSelectedCourseId('');
    // cpOptions is the all-semesters list from CoursePageConsolidated; keep it so
    // the page can filter it for the newly selected semester.
  };
```

Delete `setCpOptions([])`. Also delete the now-unused appStore selectors at `:138-141`
(`cpOptions`, `setCpOptions`, `cpSearchTerm`, `setCpSearchTerm`); nothing else in TopBar uses
them (verified by grep).

### B. `src/utils/network.ts`

Revert `:1079-1090` to the no-argument, single-key form (delete the semester param and the
`body.append('semesterSubId', ...)` line):

```ts
  async getCoursePage(): Promise<string> {
    const cacheKey = 'course_page_consolidated';
    return this.fetchWithCache(cacheKey, async () => {
      const body = new URLSearchParams();
      body.append('_csrf', this.csrf);
      body.append('authorizedID', this.authorizedID);
      body.append('verifyMenu', 'true');
      body.append('nocache', '@(new Date().getTime())');
      ...
```

Reason: the endpoint supplies the whole list; a per-semester key/param only creates partial,
long-lived caches. Keep AP's `getApCourseOptions(sem)` (`network.ts:1649-1655`) untouched —
that endpoint *is* semester-aware.

### C. `src/hooks/useCoursePage.ts`

1. `:136`: `let html = await network.getCoursePage();`
2. Delete the semester-agnostic fragment fallback at `:139-143`.
3. Delete `fallbackFromTimetable` (`:89-108`) and its three call sites (`:128`, `:131`,
   `:148`, `:155`). It is the "same courses, new-semester label" generator.
4. Guard the non-AP fetch so it runs only when the all-semester list is absent: add
   `if (cpOptions.length > 0) return;` at the start of the non-AP `try` (before `:136`) and
   add `cpOptions.length` to the effect deps (`:162-170`). AP keeps its existing per-semester
   fetch; leave `selectedSem` in the deps for AP.
5. `:245`: `const currentOption = cpOptions.find((o) => o.classId === selectedOptionId && isSameSemester(o.semester, selectedSem));`
6. Details effect `:172-243`: `setData(null);` immediately after the `if (!opt) return;`
   guard (or at the top of the effect) so old-semester syllabus/materials cannot linger.
7. Marks/grades effect `:247-285`: in the `!currentOption` branch and/or just before
   `fetchMarksAndGrades()`, call `setCourseMarks(null); setCourseGrade(null);` so a semester
   without marks/grades does not inherit the previous semester's values.

Optional (not required for the reported symptom): scope `courseTimetable`, `courseAttendance`
and `courseAssignments` (`:445-494`) by `selectedSem` too, and stop `dashboardSlice.ts:435,609`
from stomping `cpSelectedSem` on background sync.

### D. Regression test — `src/hooks/__tests__/useCoursePage.semester.test.tsx`

- Rewrite `switchSem` (`:143-151`) to mirror the fixed TopBar: clear only the selected id,
  **keep** `cpOptions`.
- Change the existing network test (`:232-255`) to assert `getCoursePage()` takes no
  argument, uses key `course_page_consolidated`, and `body` contains no `semesterSubId`.
- Add a case with an all-semester consolidated page:

```ts
const allSemHtml = `<select id="courseId">
  <option value="a" data-courseid="${OLD_SEM}X1" data-semestr="${OLD_SEM}" data-crstype="TH">0 - CSE1001 - Old - 4</option>
  <option value="b" data-courseid="${NEW_SEM}X1" data-semestr="${NEW_SEM}" data-crstype="TH">1 - CSE2002 - New - 4</option>
</select>`;
// mock getCoursePage: async () => allSemHtml
await render(network, OLD_SEM, [optionFor(OLD_SEM)], `${OLD_SEM}X1`);
await switchSem(NEW_SEM); // no option clearing
expect(controller.current!.selected).toBe(`${NEW_SEM}X1`);
expect(controller.current!.options.map(o => o.semester)).toContain(NEW_SEM);
```

- Add a UI-level regression (scratch `e2e-realistic.test.tsx` is a ready template) rendering
  `TopBar` + `ContentRouter`, firing `change` on `m3e-select`, and asserting the visible
  course title changes to the new semester's course. With current source (options cleared +
  semester-scoped refetch) this fails with "No courses found for this semester"; with A–C it
  passes.

### Garbage / broken logic to delete

- `TopBar.tsx:210` `setCpOptions([])` — destroys the all-semester option list (the real bug).
- `TopBar.tsx:138-141` — four unused selectors.
- `useCoursePage.ts:139-143` — fragment fallback with no semester, overwrites the good list.
- `useCoursePage.ts:89-108` (+ calls at `:128,:131,:148,:155`) — timetable relabelling fallback.
- `network.ts:1080-1082,1090` — misleading per-semester key / ignored POST param.
- `app.tsx:195-196` — unused `cpSelectedSem` / `setCpSelectedSem` destructuring.
- The 2689c96 test case asserting `course_page_${NEW_SEM}` and `semesterSubId=...` encodes the
  wrong behaviour; replace it.

---

## What I did not verify / risk

No live VTOP response was captured for the Vellore consolidated endpoint; the "all semesters in
one list" conclusion is backed by the parser/`data-semestr` design, the sibling Android client,
and an independent VTOP extension. If VTOP ever starts honouring `semesterSubId` and returns a
single-semester list, the fix above still works for the current semester and simply shows the
empty state for past semesters (no fabricated data) — past-semester materials would then need a
timetable-derived option source, which is a larger change. I also did not run the full `bun test`
suite after the proposed edits (this was a read-only investigation).
