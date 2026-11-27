# Stage 5 — Inventive Catalyst (TRIZ) strategic review

**Target:** `docs/research/app-parity-findings.md`, full file, feature-level (DetailedRange N/A)
**Mode:** REVIEW (step 5 initial strategic review)
**Context read:** `docs/research/app-style-translation-sheet.md`, `docs/research/extension-capability-audit.md`

## Verdict

No false compromise detected.

The target is a gap analysis, not a design. It commits to no architecture and declares no trade-off unavoidable. Every item under "Points that need stress-testing" is either a hard platform bound or an explicitly open question. Platform invariants are immutable bounds, not contradictions to be eliminated, so applying a TRIZ transform to them here would manufacture a problem the text does not contain. No catalog pattern is applied and no secondary operational liabilities are introduced.

## What is wrong with the document

1. **The three documents disagree on motion, and this one does not reconcile them.** The translation sheet prescribes View Transitions plus a JS reduced-motion guard; the capability audit says View Transitions are Chrome/Edge-only and FLIP is the portable fallback; this document reduces both to "a second motion path is needed." An implementer reading the three side by side has no single answer for what to build.

2. **The canonical-reference conflict is flagged but not resolved (point 1).** "The reports disagree about which reference wins" names the problem without giving a precedence rule between the uncommitted app working tree, the accepted decision documents, and the screenshot. Every fidelity decision downstream depends on this, so leaving it open blocks the rest of the port.

3. **Point 6 carries a resolved disagreement forward as if it were still open.** It states that the capability audit calls the agreement item stale/satisfied while the translation sheet is silent, then stops. The capability audit (section 5) actually settles the question; the findings document does not say which claim is true.

4. **Point 7 acknowledges a delivery blocker as a note.** No test strategy for visual fidelity, responsive breakpoints, or the sync rewrite. The sync rewrite touches OAuth scope, deterministic IDs, and one-way reconciliation; shipping that without a test strategy is a risk, not an observation.

5. **Decided versus negotiable is not marked.** Paragraph 14 presents "Retop wins any conflict," the dedicated calendar, re-consent, and "hard to reverse" as facts inherited from the app agreement and ADR 0013. If this document is the stress-test brief, a reader cannot tell which of these are fixed inputs and which are still open to challenge.

These are documentation and coordination gaps, not architectural false compromises. Fixing them means stating precedence, closing open questions with the evidence already in hand, and marking inherited decisions as such. No architectural pattern or interface change is warranted, so none is recommended and no secondary liabilities attach.

## Candidates checked and rejected as TRIZ findings

- **Wallpaper seed colours and haptics (point 2):** genuine theoretical invariants. No web or extension API exposes wallpaper-derived seed colours or native haptics. Immutable bounds; not to be transformed.
- **Firefox View Transitions gap (point 3):** a real browser capability difference. A code branch somewhere is unavoidable, so "a second motion path" is a consequence, not a surrendered trade-off. Hiding the branch behind one motion module would be reasonable encapsulation, but it does not eliminate a contradiction, so I am not raising it as a finding.
- **Calendar sync re-consent, dedicated calendar, one-time cleanup (paragraph 14):** decisions already made in the app's calendar sync agreement and ADR 0013 and merely reported here. This document accepts no new compromise.
- **Live Brief seven states and missing data (point 5), four unmodelled app concepts (paragraph 16):** stated gaps and unresolved questions, not accepted trade-offs.

## Not checked

DetailedRange was N/A, so I did no line-by-line verification and did not re-open the app working tree or the decision documents. I relied on the two supplied reports for factual claims; the disagreements listed above are drawn from comparing those reports with the target, not from independent verification of the source code.
