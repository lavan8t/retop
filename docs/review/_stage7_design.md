# Design review — app-parity-findings.md

**Target:** `docs/research/app-parity-findings.md`, FeatureRange full file (lines 1-26); DetailedRange N/A.
**Mode:** REVIEW, against the Feature Specification Standard.
**Context read:** `docs/research/app-style-translation-sheet.md`, `docs/research/extension-capability-audit.md`, plus the app-side `docs/CALENDAR_SYNC_AGREEMENT.md`, `docs/adr/0013-authoritative-one-way-dedicated-app-calendar.md`, and this repo's `docs/adr/0001-translate-app-ui-into-extension-tokens.md`.

## Verdict

The document fails the Feature Specification Standard. It is a summary of two research reports, not a specification, and it is being used as the review target for a map that includes an OAuth scope change and a destructive one-time migration. It commits to a single sync design with no alternatives evaluation, lists seven open risks with no mitigations, and reduces two authoritative but contradictory sync documents to the phrase "Retop wins any conflict." A fresh reader cannot tell what to build, which reference is authoritative, or what happens to user data. The gap between the document's confidence ("already has all the Material 3 colour roles it needs", "That decision is hard to reverse") and its actual evidence is the main problem.

## Findings

### Finding 1 — Blocker

**Affected scope:** whole file, especially lines 8, 12, 14, 16 and 18-26.

**Finding:** The Alternatives Rule is not met. The standard says a specification fails if it proposes one path without proving other viable designs were considered and rejected for concrete technical or scope reasons. The document proposes four slices and one specific sync design (separate calendar, fixed IDs, start date, Retop-wins conflicts, wider permission, re-consent, one-time cleanup). It evaluates no alternatives for any of them. ADR 0001 (`docs/adr/0001-…:7-10`) does contain two rejected options — pixel-copying Compose markup and approximating with existing components — but the target drops both. There are no sync alternatives at all: keep writing to primary with the current write-only scope, adopt two-way sync, let users create their own calendar, or skip the legacy cleanup. Line 20 refers to "the accepted decision documents" without linking them; the standard disallows attributing a rejection to a maintainer or decision without a linked issue, discussion or PR.

**Recommendation:** Add an Alternatives Considered section. Carry forward the ADR 0001 options with their links and reasons, and evaluate at least the four sync alternatives above with concrete cost, complexity, migration and data-loss trade-offs. Mark every inherited decision as fixed or open.

### Finding 2 — Blocker

**Affected scope:** line 14; app-side `CALENDAR_SYNC_AGREEMENT.md:73,75-77` versus ADR 0013 `:19`.

**Finding:** The two documents this file claims to summarise disagree on the core conflict mechanism, and the target hides the disagreement. ADR 0013 mandates deterministic `extendedProperties.private` metadata (`retopManaged`, `retopEventId`, hash) and says Retop reverts external edits and deletes rogue events. The current agreement explicitly forbids `extendedProperties` in the payload and defines dedup with a hash of the drafted event IDs plus an owned-ID map. The capability audit (section 3) silently picks the ADR side, so one report has already chosen; the target does not disclose that either. From line 14 alone, an implementer cannot know which mechanism to build, and "Retop wins any conflict" is not a mechanism.

**Recommendation:** State which document governs the extension port and why. If the extension must diverge from Android, say so and define the extension's conflict detection and deletion rule precisely. Link both documents from the target so a fresh reader can check the decision.

### Finding 3 — Blocker

**Affected scope:** line 14; capability audit lines 27-31 and 50; agreement lines 9, 22-25; ADR 0013 lines 17-20.

**Finding:** Three destructive or hard-to-reverse operations are described in prose with no failure modes, consent flow, rollback or state machine:

- One-time deletion of old events from the user's primary calendar. The document does not say that deletion must be limited to IDs in the old map, that failures must be logged without blocking sync, or that the user must be told. A lost or partial ID map makes scoped deletion impossible.
- "Retop wins any conflict." ADR 0013 means user edits made inside Google Calendar are reverted on the next sync. The target presents this as a feature with no user-facing warning, no calendar description, and no in-app event creation path to give users somewhere else to edit.
- Full `calendar` scope plus re-consent. The audit says the token flow in the MV3 service worker is non-interactive and the client id is a placeholder. The target says only "a wider permission, user re-consent." It does not address that the full calendar scope is a restricted Google scope requiring OAuth verification and a published privacy policy for a store extension, nor how an interactive re-consent is triggered from a non-interactive flow.

Also missing: the storage scope keyed by `regNo` plus signed-in email and the migration from the current global email-keyed ID map; the unlink behaviour, where ADR 0013 deletes the whole dedicated calendar in one call; and the consequence of resetting the ID map, which duplicates events.

**Recommendation:** Add a Risks & Mitigations subsection that requires explicit user confirmation before primary-calendar deletion, deletion only of IDs recorded in the old map, logged non-blocking failures, an interactive re-consent path, a verified OAuth client before release, a `regNo`+email storage scope with a written migration and rollback, and a defined unlink flow.

### Finding 4 — Major

**Affected scope:** line 14; capability audit lines 23 and 30-31; agreement lines 74-77.

**Finding:** No cost or quota analysis. Reconciliation needs a listing pass over the dedicated calendar from the anchor date to find rogue events, while the current implementation caps sync at 250 operations, makes one REST call per operation, and has no listing pass. The document gives no expected event volume, pagination strategy, worst-case call count per sync, per-user quota exposure or token budget. The full calendar scope also has a real delivery cost — OAuth review time and an external privacy policy — that is reduced to "a wider permission."

**Recommendation:** Add a short economics section: events per semester, pagination for `events.list`, worst-case calls per sync, and a decision on whether the map ships behind an unverified OAuth client.

### Finding 5 — Major

**Affected scope:** line 14; ADR 0013 `:26`.

**Finding:** "That decision is hard to reverse" is asserted without evidence and is broader than its source. ADR 0013 narrows the claim: only moving from one-way reconciliation to two-way sync is hard, because it would need incremental `syncToken` tracking and user-event ownership partitioning. The scope change, calendar creation, re-consent and ID map are all reversible by deleting the dedicated calendar and rebuilding the mapping. Overstating the claim hides the part that actually needs care and is an unbacked assertion about system behaviour.

**Recommendation:** Link the ADR and restate the narrow claim. List reversible and irreversible components separately.

### Finding 6 — Major

**Affected scope:** line 12; translation sheet lines 18-21, 29-37, 56, 60-65, 84-89.

**Finding:** The summary "the app's roles map onto them directly; the gaps are in radii, a few small type sizes, alpha tints, and motion" is contradicted by the source report. It also records: no token for transparent, no named alpha tokens, no `surfaceTint` equivalent, attendance colours only approximate, no Title font family (one family serves both sans and expanded), arbitrary 9/10/13/17/36/48/4px sizes with no tokens, no radius or space tokens, and component geometry the extension does not have at all — Live Brief Card and Academic Stat Cards do not exist, calendar cells use different classification with no connections, and sync UI grouping is absent. A reader scoping from line 12 will expect a token pass and miss a component build.

**Recommendation:** Replace the sentence with the exact gap list, split into token work, new components and non-portable items, citing the source lines.

### Finding 7 — Major

**Affected scope:** line 20; ADR 0001 lines 5 and 14.

**Finding:** The reference is not pinned and the precedence rule is missing. ADR 0001 already settles precedence: fidelity is judged against the app's current UI through the translation sheet, not against a screenshot alone. But the "current UI" is an uncommitted working tree with no commit hash or snapshot, so a fresh session cannot reproduce it. The document names the conflict and stops. Two implementers will pick different baselines and neither result will be checkable.

**Recommendation:** Pin the app commit or freeze a source snapshot, state that ADR 0001 governs and the screenshot is illustrative, and enumerate the specific divergences where the uncommitted tree must win.

### Finding 8 — Major

**Affected scope:** lines 21-25 (stress-test points 2-6).

**Finding:** The risk section records problems without mitigations, which the standard requires. Point 2 names wallpaper colours and haptics as non-portable but does not decide the replacement, although the translation sheet already proposes `.press-spring`/`active:scale-95` and dropping haptics. Point 3 says a second motion path is needed without naming FLIP or the JS `matchMedia` guard that View Transitions require. Point 4 says the reports do not settle popup drag-dismiss, but the translation sheet section 5 already specifies Pointer events plus WAAPI/FLIP — the target contradicts its own source. Point 5 says the Live Brief Card needs seven states without listing them, their data sources or fallbacks. Point 6 reports an agreement item as satisfied on one report's word. That conclusion is unreliable: the capability audit's section 5 was written against an older agreement, the agreement at line 88 is still unchecked, and sections 2 and 2a now impose deterministic IDs and one-time cleanup that the extension does not meet.

**Recommendation:** Turn each point into a decision with a named mechanism and a mitigation. For point 6, re-check the current agreement rather than repeating the audit's reading.

### Finding 9 — Major

**Affected scope:** lines 3-8, 16 and 26.

**Finding:** The standard's remaining core sections are absent. There is no problem statement explaining why the port is worth the OAuth and migration cost; no non-goals, although ADR 0001 says the rest of the app is out of scope; no architecture or data flow showing how sync feeds the calendar, how the Live Brief states get data, or how theme variables reach components; and no acceptance criteria. "Exact style", "phone and tablet widths" and "respect reduced motion" are phrases with no measurable threshold, and line 26 admits there is no test strategy. The document cannot pass the standard's fresh-reader test.

**Recommendation:** Add short Problem, Goals/Non-Goals, Architecture and Acceptance Criteria sections. Define "exact style" as token-by-token parity against the pinned app tree, adopt the translation sheet's breakpoint values, and state the reduced-motion check per surface.

### Finding 10 — Major

**Affected scope:** line 16 versus line 8; capability audit lines 35-40.

**Finding:** Scope is ambiguous for the four unmodelled app concepts. Line 8 defines the destination as four slices that do not include App Events, Class Overrides, Merged Class Slots or multi-semester continuity; line 16 says they need new storage and parsing. A reader cannot tell whether they are in this map or deferred. The audit also lists academic leave, peer-calendar selection and additional App Event fields (`placement`, `boundClassOccurrenceKey`, course link) that the target omits.

**Recommendation:** Move the four concepts explicitly into Non-Goals for this map, or into Goals with a schema. Reconcile the gap list with capability audit section 4.

## What I did not verify

I did not open the extension source files, the app working tree, or `p1-home.png`, so I could not confirm that the cited line numbers and the "current UI" are still accurate. I did not check whether the placeholder OAuth client id has been replaced in the manifests. I relied on the two supplied reports for the extension-side claims, but I did open the app-side agreement, ADR 0013 and ADR 0001 directly; the contradictions in Findings 2, 3 and 5 come from those files, not from the reports.
