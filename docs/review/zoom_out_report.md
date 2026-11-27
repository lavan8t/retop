# Goldfish Review Report

**Target:** `docs/research/app-parity-findings.md` (full file, lines 1–26)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-zoom-out` | completed |
| `egm-inventive-catalyst` | completed |

## Prioritized Findings (Blockers -> Major -> Nits)

### No pinned canonical reference — Blockers
* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst`
* **Affected Scope:** lines 3–8 and 20; ADR 0001 line 14
* **Discrepancy Description:** ADR 0001 already sets the fidelity rule: judge against the app's current UI through the token translation sheet, not against the screenshot. The findings document reopens this as "the reports disagree about which reference wins." The translation sheet itself cites an uncommitted app working tree, so the sheet may be stale.
* **Rationale & Recommendation:** Pin one reference and its commit. Treat the accepted decision documents plus the translation sheet at that commit as authoritative; do not treat the screenshot or uncommitted tree as the fidelity bar. Remove the screenshot from acceptance.

### Stated scope is four slices; actual scope is a data-model rebuild plus an irreversible sync rewrite — Blocker
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** lines 8, 14, 16, 24; ADR 0001 lines 5 and 16
* **Discrepancy Description:** ADR 0001 limits the effort to four surfaces and defers calendar sync ownership and OAuth scope to a separate ticket because the change is hard to reverse. The findings fold the dedicated-calendar rewrite into slice 4 and list four unmodelled app concepts as neutral findings. No smallest shippable unit is identified.
* **Rationale & Recommendation:** Port the four surfaces against existing storage and the existing write path. Keep the sync rewrite out unless the separate ticket has been accepted. Write every excluded item down as excluded.

### Sync rewrite treated as required rather than as a decision gate — Major
* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst`
* **Affected Scope:** lines 14 and 25
* **Discrepancy Description:** Broader OAuth scope with re-consent, a Retop-owned calendar, deterministic IDs, per-regNo storage, authoritative deletion of rogue events, an anchor date and one-time legacy cleanup are recorded as facts and then left open. The document does not ask whether deterministic IDs on the current primary-calendar path would remove most of the risk without new storage or re-consent.
* **Rationale & Recommendation:** Make this an explicit, separately approved decision. Reuse the existing ID map and write path; the audit notes that resetting the map duplicates events.

### "Exact style" remains a target the document admits cannot be met — Major
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** lines 12 and 21–22; ADR 0001 line 5
* **Discrepancy Description:** ADR 0001 concedes there is no web equivalent for wallpaper colours, haptics and native shared-element transitions. The findings keep these as open work, which implies two motion engines and pixel matching across them.
* **Rationale & Recommendation:** Cut those targets explicitly. Set the fidelity bar to the token translation: colour roles, type, radii, spacing, opacity and simple transitions. Drop shared-element motion on Firefox rather than leaving it unresolved.

### No reuse inventory — Major
* **Reviewer Lens:** `egm-zoom-out`
* **Affected Scope:** lines 12 and 18–27
* **Discrepancy Description:** Both source reports identify existing primitives — `applyTheme()` and `--md-sys-color-*`, motion constants and the reduced-motion kill-switch, `LazyCalendarDay`, `SolidStatCard`, `SyncManager`, the snap pager, ICS row merging and `semesterContinuity.ts`. The findings compress this to one sentence about colour roles.
* **Rationale & Recommendation:** Add a short inventory of what is reused versus the few genuinely new pieces: a couple of tokens, one motion helper and sync storage.

### Motion guidance is scattered across three documents — Major
* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** line 22
* **Discrepancy Description:** The translation sheet prescribes View Transitions plus a JS reduced-motion guard; the capability audit says View Transitions are Chrome/Edge-only and recommends FLIP as the portable fallback; the findings reduce both to "a second motion path is needed." No single answer exists for what to build.
* **Rationale & Recommendation:** Choose one motion mechanism per capability and state it in one place, with the reduced-motion guard.

### Decided versus negotiable is not marked — Major
* **Reviewer Lens:** `egm-inventive-catalyst`
* **Affected Scope:** line 14
* **Discrepancy Description:** "Retop wins any conflict", the dedicated calendar, re-consent and "hard to reverse" are presented as facts inherited from the app agreement and ADR 0013. A reader cannot tell which are fixed inputs and which remain open to challenge in the extension.
* **Rationale & Recommendation:** Mark inherited decisions as such and list the extension-side decisions still open.

### The stale agreement checkbox is carried forward as a disagreement — Nit
* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst`
* **Affected Scope:** line 25
* **Discrepancy Description:** The capability audit already resolves the item as satisfied; the translation sheet is about UI tokens and has no reason to address it.
* **Rationale & Recommendation:** Remove the item from the stress-test list or mark it closed with the evidence.

### Test-strategy gap is identified but not specified — Nit
* **Reviewer Lens:** `egm-zoom-out`, `egm-inventive-catalyst`
* **Affected Scope:** line 27
* **Discrepancy Description:** Correct to flag, but the smallest useful checks can be stated now.
* **Rationale & Recommendation:** Name token/role assertions, one responsive check per surface, one reduced-motion assertion per new animation, and unit tests for deterministic IDs and sync diff logic.
