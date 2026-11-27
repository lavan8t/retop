# Glossary

The domain vocabulary of retop. Use these terms as written in issues, refactor proposals, test names and module names. If a concept you need is not here, that is a gap for `/domain-modeling`, not a reason to invent a synonym (see `docs/agents/domain.md`).

**Module names must come from this glossary.** A deep module is named after the domain concept it owns: introduce the term here first, then name the module after it.

## Terms

### Course material
A file or web link listed under a course on VTOP's course page, with a title, faculty, category, module, upload date and file id. `courseMaterials.ts` turns the flat list into faculty-grouped, sorted, faculty-annotated entries.

### Semester identity
The canonical key (`canonicalSemesterId`) used to compare semester IDs such as `VL20262701`, plus the display-label cleanup VTOP labels need. Comparison never reaches presentation code.

### Session facts
The current session's `csrf`, `regNo` and `mode`. `regNo` is the registration number VTOP renders as `authorizedID` / `authorizedIDX`, never the sign-in `username`; `mode` is `ambient` (same-origin, browser-owned cookie jar) or `jar`. One mutable seam owns extraction, fallback chains, refresh and mirroring to legacy globals.

### Regular captcha retry
A bounded fresh-handshake retry after a reCAPTCHA-class sign-in signal, before any handoff to VTOP's native login.

### Course download
Fully planned work for one course material: a VTOP-scoped URL, the `_csrf` / `authorizedID` / `fileId` POST body, and the exact `retop/coursepage/<semester>/<course>/<faculty>/...` filename. The worker adapter only executes the plan; naming rules never drift into it.

### Presentation roles
A faculty group's role in the course-page presentation. `isAssignedFaculty` matches the assigned faculty by employee ID or name tokens; that group sorts first and is badged "Assigned Faculty."

### Selectable row
A course-material row rendered with a checkbox. Only rows whose category is downloadable become `downloadableSelections`, which drive the Select all and Download selected bulk downloads.

### Home Timeline
The Home surface's vertical day-by-day academic feed, grouped under month and semester headers, showing classes, exams, holidays and leaves.
_Avoid_: Lazy calendar, day list, agenda feed

### Live Brief Card
The primary card on the Home surface that surfaces one highest-priority academic state — ongoing class, due assignment, exam, upcoming class, holiday or all clear — and expands into an action sheet.
_Avoid_: Brief card, hero card, greeting card

### Academic Stat Cards
The companion metric tiles showing CGPA, earned credits and attendance beside the Live Brief Card, reordered by the CGPA threshold.
_Avoid_: Mini cards, companion cards, stat tiles

### Dedicated App Calendar
A secondary Google Calendar owned exclusively by Retop for academic data, separate from the student's personal calendars.
_Avoid_: Primary calendar, personal calendar

### Sync Anchor Date
The calendar date from which Retop synchronises schedule items into the Dedicated App Calendar, without backfilling earlier history.
_Avoid_: Backfill cutoff, start-of-semester date

### Authoritative One-Way Sync
The contract in which Retop is the sole source of truth for the Dedicated App Calendar and external edits are reverted on the next sync.
_Avoid_: Two-way sync, bidirectional sync, calendar mirror
