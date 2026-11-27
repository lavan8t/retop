# Goldfish Review Report

**Target:** `docs/research/app-parity-findings.md` (whole file, lines 1–26; no separate implementation-plan section)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-implementation-readiness` | completed |
| `egm-codebase-details` | completed |
| `egm-style` | completed |

## Prioritized Findings (Blockers -> Major -> Nits)

### The file is research, not an implementation plan — Blocker
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** whole file; lines 3 and 27
* **Discrepancy Description:** The Implementation Readiness Standard requires a file boundary with Create/Modify/Delete marks, actionable steps, data schemas, migration and rollback, a test plan and phases. The file has none. It is explicitly labelled as written before implementation and admits no test strategy exists.
* **Rationale & Recommendation:** Use this document only as an input to a separate implementation plan. Produce the executable spec in ticket #27 before handing any work to an implementer.

### Seven decisions are left to the implementer — Blocker
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** lines 18–26
* **Discrepancy Description:** Reference precedence, non-portable Compose details, the Firefox fallback, popup inclusion, Live Brief fallbacks, the agreement item and the test strategy are all listed as open. None has an owner or an exit condition.
* **Rationale & Recommendation:** Resolve each in the Wayfinder grilling tickets, then restate the decisions in the spec. Do not hand an implementer a choice list.

### Sync migration details are absent — Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** lines 14 and 16
* **Discrepancy Description:** The target names a dedicated calendar, fixed IDs, an anchor date and Retop-wins conflicts in prose only. No scope string, calendar identity, ID algorithm, storage key, hash rule, anchor field, cleanup procedure or rollback. The four unmodelled concepts have no schema, fields, types or parsing rules.
* **Rationale & Recommendation:** Spell out the concrete values from the capability audit and the app-side agreement/ADR, and define fields and persistence for each concept before UI work.

### "The reports disagree about which reference wins" is factually wrong — Major
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** line 20
* **Discrepancy Description:** The translation sheet says "Port roles, not screenshot literals" and ADR 0001 says fidelity is judged against the app's current UI through the translation sheet, not the screenshot. The capability audit takes no position. The real problem is drift: the app tree is uncommitted and the sheet cites it without a commit hash.
* **Rationale & Recommendation:** State the actual positions, pin a commit or freeze a snapshot, and name the specific divergences where the uncommitted tree must win.

### The Firefox claim is overstated — Major
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** line 22
* **Discrepancy Description:** The audit scopes the gap to the declared baseline `strict_min_version: 142.0`. Same-document View Transitions shipped in Firefox 144, so "Firefox does not support View Transitions" is false for later versions. The repository only proves no shared-element code exists today.
* **Rationale & Recommendation:** State that the declared minimum Firefox 142 lacks the API, so the FLIP fallback is required for that baseline only. Verify the Firefox 144 claim against current browser documentation before relying on it.

### Test strategy is absent — Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** lines 8 and 27
* **Discrepancy Description:** No cases for visual fidelity, responsive breakpoints, sync rewrite, reduced motion or cross-browser behaviour. The sync rewrite needs cases for deterministic IDs, 409-to-PATCH, rogue-event deletion, anchor date and legacy cleanup.
* **Rationale & Recommendation:** Add concrete happy-path and edge-case tests plus a responsive and reduced-motion matrix.

### Breakpoints and phasing are not actionable — Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** line 8
* **Discrepancy Description:** "Phone and tablet widths" has no values, though the translation sheet supplies pager widths and a stat-card order flip. The four slices have dependencies — storage before sync, data models before brief states, tokens before UI, motion mechanism before animations — but no order or checkpoints are given.
* **Rationale & Recommendation:** Adopt the translation sheet's breakpoints and partition the work into phases with a buildable, testable checkpoint at each.

### Data gap list is incomplete and reuse candidates are omitted — Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** line 16
* **Discrepancy Description:** The audit also identifies academic leave, peer-calendar selection and extra App Event fields. It also records existing primitives the target omits: unused `CustomCalendarEvent`, ICS adjacent-block merging, read-side day-order overrides and `semesterContinuity.ts`.
* **Rationale & Recommendation:** Reconcile the full gap list and state which existing primitives will be extended rather than rebuilt.

### Colour-role coverage is overstated — Major
* **Reviewer Lens:** `egm-style`, `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** line 12
* **Discrepancy Description:** The translation sheet lists four colour gaps: transparent fills, alpha copies, `surfaceTint` and attendance roles.
* **Rationale & Recommendation:** Narrow the claim to the exact-match role set and name the four exceptions.

### Reduced-motion and cross-browser handling is under-specified — Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** lines 8 and 22
* **Discrepancy Description:** The global CSS kill-switch does not cover View Transitions, which need a JS `matchMedia` guard. No portable path is adopted.
* **Rationale & Recommendation:** Specify the FLIP fallback and the guard, and name which components use each path.

### Nits
* **Reviewer Lens:** `egm-codebase-details`, `egm-style`
* **Affected Scope:** lines 12, 16 and 24
* **Discrepancy Description:** The count of seven Live Brief states is correct but their provenance and the missing fields are not given; "ideas" should be "concepts"; "sync rewrite" should use the audit's exact term.
* **Rationale & Recommendation:** Cite `AcademicPriorityResolver.kt:19-123` for the states and use the source terminology.

## Claims verified accurate

Slice list and constraints; crossfade-only motion with no shared-element code; current `calendar.events` scope and primary-calendar writes with server-assigned IDs; wallpaper, haptics and native shared-element unavailability; calendar day cells with `title=` tooltip and no popup; the stale agreement checkbox (subject to the critic's caveat that the current agreement has since gained new requirements); absence of a test strategy in both reports.
