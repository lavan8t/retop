# Semester propagation recon — Course Page (read-only)

**Symptom reproduced in a scratch harness (no repo files touched):** switching the top-nav Course Page semester updates the dropdown label, but the course list/detail stays on the old semester (AP: the old course is silently re-tagged with the new semester; non-AP: either "No courses found" or the same current-semester options).

## 1. Selector → state write

- Desktop: `src/components/layout/TopBar.tsx:391-401`; mobile duplicate: `:619-628`. Both call `handleCoursePageSemChange` (`TopBar.tsx:206-211`), which:
  1. `setCpSelectedSem(sem)` — dataStore, `src/store/slices/timetableSlice.ts:126-127`;
  2. `setCpSelectedCourseId('')` — appStore, `src/store/appStore.ts:115-116`;
  3. `setCpOptions([])` — appStore, `:111-112`, "to force refetch" (`TopBar.tsx:209-210`).
- `SemesterDropdown` (`src/components/ui/Dropdown.tsx:104-125`) maps each `Semester` to `{ id: sem.id, label: formatSemesterShorthand(...) }`; `Dropdown.handleChange` (`:56-60`) returns **`sem.id`, a string**, never the label. Initial `cpSelectedSem` is set from `ttDefault` at `src/store/slices/dashboardSlice.ts:435`.

## 2. What the Course Page reads

`ContentRouter.tsx:117-131` passes `selectedSem={dataState.cpSelectedSem}` (`:126`) and `cpOptions` from appStore (`:122`). `CoursePage` (`src/pages/course-page.tsx:43-99`) forwards both into `useCoursePageData` (`:90-99`); the course-list filter `cpOptions.filter(o => isSameSemester(o.semester, selectedSem))` lives at `:169-172`. `CoursePage` itself does not use the `setSelectedSem` prop (`:51` declared, not destructured at `:57-65`).

This is **reactive, not a one-time snapshot**: `useDataStore()`/`useAppStore()` are whole-store subscriptions (`ContentRouter.tsx:34-35`), and the hook's effects list `selectedSem` in their deps (`src/hooks/useCoursePage.ts:162-170`, `:243`, `:285`, `:366`). The state write does reach the page. The failure is in **what the re-run fetches**.

## 3. Exact failing path

**Non-AP (Vellore/Chennai):** `TopBar` clears options → options effect re-runs (`useCoursePage.ts:88-170`) → `network.getCoursePage()` at `:136`. That method (`src/utils/network.ts:1079-1104`) takes **no semester argument**, uses the fixed cache key `course_page_consolidated` (`:1080`, 1-day default expiry at `network.ts:593-607`), and returns the current semester's `select#courseId` whose `data-semestr` is the current semester (`src/parsers/course-page.ts:122-154`). `coursesInSem` at `useCoursePage.ts:77-79` is therefore empty for the newly selected semester. The guard at `:83` (`coursesInSem.length > 0`) refuses to clear the stale `selectedOptionId`, and `fallbackFromTimetable` (`:91-108`) can repopulate options from `ttCourses` (current timetable semester) tagged with the *new* `sem` (`:99`, `:105`). Scratch run: before `selectedSem=VL20262701/C1`; after `VL20262702` → `cpOptions` still `[C1,C2]` with `semester="VL20262701"`, `selectedOptionId=""`. No semester-aware fetch exists anywhere in `network.ts` for the non-AP course page.

**AP:** the options effect does pass the semester (`useCoursePage.ts:115-127`: `getApCourseOptions(effectiveSem)` at `:124`), so AP is mostly correct. But when that response yields no parsed options (`:127-128`) — or throws (`:129-132`) — `fallbackFromTimetable(effectiveSem)` fabricates options from **current-semester** `ttCourses` and labels them with the **new** semester (`:95-105`). Scratch run (AP shell `AP2026273`→`AP2026272`, empty options response): `cpOptions` after switch = `[{classId:'AP2026273X1', semester:'AP2026272'}]`, `currentOption` unchanged. This is the literal "same courses, new semester label" bug.

Contrast with pages that work: timetable selector (`TopBar.tsx:303-307`) → `handleTimetableSemChange` (`app.tsx:339-349`) → `loadTimetable(..., semId, true)` → `fetchVtopApi('processViewTimeTable', { semesterSubId: semId })` (`timetableSlice.ts:54-84`). Attendance (`TopBar.tsx:445-449`) → `attSelectedSem` → `AttendancePage` effect at `src/pages/attendance.tsx:83-85` → `fetchDetailedAttendance(network, sem, ...)` (`:63-81`). DA/exam selectors call `fetchDACourses(network,id)` / `fetchExamSchedule(network,id)` inline (`TopBar.tsx:409-418`, `:427-436`). Course Page alone relies on a state-clearing side effect plus a fetch that ignores the selected semester.

## 4. Smallest fix (3 surgical edits)

1. **`src/hooks/useCoursePage.ts:93`** — never relabel current-semester timetable courses as another semester:
   ```ts
   if (cpOptions.length > 0) return;
   // shortcut: ttCourses belongs to ttSelectedSem only; upgrade when timetable is per-semester cached
   if (!isSameSemester(ttSelectedSem, sem)) return;
   ```
2. **`src/hooks/useCoursePage.ts:83-85`** — clear a stale selection when no option matches the new semester (so the UI shows the empty state instead of the old course):
   ```ts
   if (!isCurrentValid) setSelectedOptionId(coursesInSem[0]?.classId ?? '');
   ```
   (Setting `''` when already `''` is a no-op in React; no loop.)
3. **`src/utils/network.ts:1079-1084` + `src/hooks/useCoursePage.ts:136`** — make the non-AP options fetch semester-aware:
   ```ts
   async getCoursePage(semesterSubId?: string): Promise<string> {
     const cacheKey = semesterSubId ? `course_page_${semesterSubId}` : 'course_page_consolidated';
     return this.fetchWithCache(cacheKey, async () => {
       const body = new URLSearchParams();
       // ...existing _csrf / authorizedID / verifyMenu / nocache...
       if (semesterSubId) body.append('semesterSubId', semesterSubId);
       // ...unchanged fetch...
     });
   }
   ```
   Hook: `let html = await network.getCoursePage(selectedSem);`. Alternative avoiding `network.ts`: use the already-present `fetchFragment('academics/CoursePageConsolidated/CoursePage', { semesterSubId: selectedSem })` (`useCoursePage.ts:139-142`) as the primary fetch — smaller diff, but drops offline cache coverage.

**Test:** add `src/hooks/__tests__/useCoursePage.semester.test.tsx` (happy-dom is preloaded via `bunfig.toml`; no new deps). Render a harness holding the hook with a mock network; assert (a) after an AP switch with an empty `getApCourseOptions` response, `cpOptions` stays empty and `selectedOptionId === ''` (no relabeled `ttCourses`); (b) non-AP switch calls `getCoursePage(newSem)` and options are filtered by `semester === newSem`. Run `bun test` plus `bun run lt`.

## 5. Multiple selectors / drift

Yes. TopBar renders 9 per-view desktop selectors and 9 mobile duplicates (`TopBar.tsx:298-451`, `:500-639`), each bound to a **different key**: `ttSelectedSem`, `calSelectedSem`, `marksSelectedSem`, `gradesSelectedSem`, `cpSelectedSem`, `daSelectedSem`, `examSelectedSem`, `attSelectedSem`. Grades also has a chart control writing `gradesSelectedSem` (`src/pages/grades.tsx:380-385`). They are independent: changing timetable does **not** update `cpSelectedSem`, and AP's hook can silently rewrite `cpSelectedSem` from the shell default (`useCoursePage.ts:117-122`) without touching the other keys. Dashboard only seeds them together once (`dashboardSlice.ts:432-441`), so drift after any single selector change is expected by design; the desktop/mobile pairs share a key, so they cannot drift from each other.
