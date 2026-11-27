# Goldfish Review Report

**Target:** `docs/research/app-parity-findings.md` (FeatureRange, full file lines 1–26)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` | completed |
| `egm-structural` | completed |
| `egm-style` | completed |

## Prioritized Findings (Blockers -> Major -> Nits)

### No alternatives evaluation — Blocker
* **Reviewer Lens:** `egm-design`, `egm-structural`
* **Affected Scope:** whole file; ADR 0001 lines 7–10
* **Discrepancy Description:** The Feature Specification Standard requires rejected alternatives with concrete reasons. The findings document carries forward one sync design and drops the two rejected options already recorded in ADR 0001. It evaluates none of the sync alternatives: keep the current write-only primary-calendar path, adopt two-way sync, let users create their own calendar, or skip legacy cleanup.
* **Rationale & Recommendation:** Add an Alternatives Considered section. Carry forward ADR 0001's options and evaluate the sync alternatives with cost, complexity, migration and data-loss trade-offs.

### The two sync documents contradict each other, and the target hides it — Blocker
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** line 14; app-side `CALENDAR_SYNC_AGREEMENT.md:73,75-77` versus ADR 0013 line 19
* **Discrepancy Description:** ADR 0013 mandates deterministic `extendedProperties.private` metadata and reverting external edits. The current agreement explicitly forbids `extendedProperties` in the payload and defines dedup with a hash of drafted IDs plus an owned-ID map. The capability audit silently chose the ADR side. "Retop wins any conflict" is not a mechanism.
* **Rationale & Recommendation:** State which document governs the extension port and why. If the extension must diverge, define its conflict detection and deletion rule precisely and link both documents.

### Destructive operations have no consent, failure handling or rollback — Blocker
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** line 14; audit sections 3 and 5; ADR 0013 lines 17–20
* **Discrepancy Description:** One-time deletion from the primary calendar, reverting user edits in Google Calendar, and the full `calendar` scope with re-consent are described in prose with no user warning, no limit to IDs in the old map, no non-blocking failure logging, no interactive re-consent path from a non-interactive token flow, and no migration or rollback for the new `regNo`+email storage scope. The full scope is also a restricted Google scope needing OAuth verification and a privacy policy.
* **Rationale & Recommendation:** Add Risks & Mitigations requiring explicit confirmation before deletion, scoped deletion only of mapped IDs, logged non-blocking failures, interactive re-consent, a verified OAuth client before release, a written storage migration and a defined unlink flow.

### Risk section records problems without mitigations and contradicts its sources — Major
* **Reviewer Lens:** `egm-design`, `egm-structural`, `egm-style`
* **Affected Scope:** lines 18–26
* **Discrepancy Description:** Wallpaper and haptics have no decided replacement; the second motion path is not named as FLIP with a JS `matchMedia` guard; the popup item says the reports do not describe drag-dismiss when the translation sheet specifies Pointer events plus WAAPI/FLIP; the agreement item is declared satisfied on one report's reading even though the agreement checkbox is still unchecked and sections 2/2a now impose requirements the extension does not meet.
* **Rationale & Recommendation:** Turn each point into a decision with a named mechanism and mitigation. Re-check the current agreement instead of repeating the audit's older reading.

### Colour coverage and gap list are overstated — Major
* **Reviewer Lens:** `egm-design`, `egm-style`
* **Affected Scope:** line 12
* **Discrepancy Description:** The translation sheet lists no token for transparent fills, no named alpha tokens, no `surfaceTint` equivalent, attendance roles only approximate, no Title font family, seven unsourced type sizes, no radius or space tokens, and component geometry the extension lacks entirely — the Live Brief Card and Academic Stat Cards do not exist.
* **Rationale & Recommendation:** Replace the sentence with the exact gap list, split into token work, new components and non-portable items, with source citations.

### Missing standard sections — Major
* **Reviewer Lens:** `egm-design`, `egm-structural`
* **Affected Scope:** whole file
* **Discrepancy Description:** No Problem Statement, Goals/Non-Goals, Proposed Architecture, acceptance criteria or measurable thresholds. "Exact style", "phone and tablet widths" and "respect reduced motion" cannot be tested. The two body sections are a summary and a list of open questions.
* **Rationale & Recommendation:** Add short Problem, Goals/Non-Goals, Architecture and Acceptance Criteria sections with the translation sheet's breakpoint values and per-surface reduced-motion checks.

### Traceability is missing — Major
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** lines 12–16 and 20–26
* **Discrepancy Description:** Only the two report links at lines 5–6 exist. Every later claim about the codebase or referenced artifacts is uncited, while both sources cite file paths and line numbers throughout.
* **Rationale & Recommendation:** Name and link ADR 0001, ADR 0013, the sync agreement, the screenshot and the app commit at first use.

### Scope is ambiguous for the four unmodelled app concepts — Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** lines 8, 16 and 26
* **Discrepancy Description:** The destination lists four slices that exclude App Events, Class Overrides, Merged Class Slots and multi-semester continuity, but line 16 says they need new storage and parsing. The audit also lists academic leave, peer-calendar selection and extra App Event fields the target omits.
* **Rationale & Recommendation:** Put these concepts explicitly in Non-Goals for this map, or in Goals with a schema.

### No cost or quota analysis for the sync rewrite — Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** line 14
* **Discrepancy Description:** Reconciliation needs an events listing pass from the anchor date, while the current implementation caps sync at 250 operations with one call per operation and no listing pass. No event volume, pagination, worst-case call count, quota exposure or OAuth review time is given.
* **Rationale & Recommendation:** Add a short economics section and decide whether the map ships behind an unverified OAuth client.

### "Hard to reverse" is broader than its source — Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** line 14; ADR 0013 line 26
* **Discrepancy Description:** ADR 0013 narrows the claim to moving from one-way reconciliation to two-way sync. Scope change, calendar creation, re-consent and the ID map are reversible by deleting the dedicated calendar and rebuilding the mapping.
* **Rationale & Recommendation:** Link the ADR, restate the narrow claim and list reversible and irreversible parts separately.

### Nits
* **Reviewer Lens:** `egm-style`, `egm-structural`
* **Affected Scope:** lines 3, 8, 12, 14, 16, 21–26
* **Discrepancy Description:** "Destination" adds no information over "scope"; "simple crossfades", "plain coloured boxes" and "expressive spring motion" are judgments rather than mechanisms; "ideas" understates data models; "main calendar" should be `calendars/primary/events`; link style for the map is inconsistent; "several" is unquantified.
* **Rationale & Recommendation:** Use the mechanisms and exact terms from the cited reports.
