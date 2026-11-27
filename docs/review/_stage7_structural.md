# Stage 7 — Structural review

Target: `docs/research/app-parity-findings.md` (FeatureRange 1..End; DetailedRange N/A)
Mode: REVIEW
Standard applied: Feature Specification Standard (`feature-spec-standard.md`)
Context read: `docs/research/app-style-translation-sheet.md`, `docs/research/extension-capability-audit.md`

The document is structurally clean Markdown, but it is not structured as a feature specification. The mandatory sections of the standard are absent. That mismatch is the main problem; the mechanics of the file (heading order, list syntax, links) are sound.

## Findings

### Finding 1 — Blocker
Affected scope: whole file (lines 1–26); only two H2 sections exist, at lines 10 and 18.

The file has exactly two body sections: "What the reports establish" and "Points that need stress-testing". It has no Problem Statement, no Goals & Non-Goals, no Proposed Architecture, no Alternatives Considered, and no Risks & Mitigations section. The standard names these as required areas and states the Alternatives Rule as mandatory: a single proposed path without a documented evaluation of rejected alternatives fails. There is no alternatives evaluation anywhere in the file. A fresh reader cannot see the proposed architecture, the scope boundary, or why competing designs were dropped, so the Core Principle (understand feature, motivation, trade-offs, and that risks and alternatives were addressed) is not met.

Stress test: the standard's Requirements list is non-exhaustive and qualified with "if applicable", so one could argue a research summary is exempt. But the Alternatives Rule is stated without that qualifier, and the caller explicitly applied this standard to the full file. If the correct classification is "research findings, not a spec", then the standard is the wrong blueprint for this document — that is a scope decision for the orchestrator, not a reason to treat the missing sections as acceptable. Either way the document cannot pass as a feature spec in its current structure.

### Finding 2 — Major
Affected scope: "Points that need stress-testing", lines 18–26.

This section carries risk-like items but no mitigations. The standard's Risks & Limits requires failure modes, security implications, scalability limits, and how each will be mitigated. The seven numbered items are open questions ("The reports disagree about which reference wins", "the reports do not settle the fallback behaviour", "Neither report proposes a test strategy"), not risks paired with mitigations. Line 14 notes the sync decision is "hard to reverse" but does not frame it as a risk with a mitigation or rollback path. Label or restructure this section into Risks & Mitigations, or add a separate one.

Stress test: one could read "points that need stress-testing" as a risks section in disguise. It still fails because mitigation text is absent, which is half of what the standard requires.

### Finding 3 — Major
Affected scope: all substantive claims, lines 12–16 and 20–26; link inventory at lines 5–6.

Traceability is missing. The only links in the file are the two relative report links at lines 5–6; both resolve to files that exist. Every concrete assertion after that is uncited. The file names external artifacts without linking or path-referencing them: "the accepted decision documents" and "the saved screenshot" (line 20), "the calendar sync agreement" (line 25), and, in the context of the linked reports, ADR 0001/0013 and `p1-home.png`. Both source reports cite file paths and line numbers throughout (e.g. translation sheet lines 3, 9–89; capability audit lines 3, 7–50). The target drops that convention, so a fresh reader cannot trace any claim about the codebase or the referenced artifacts back to evidence.

Stress test: a summary document is allowed to be shorter than its sources. It is not allowed to make unverifiable claims about a codebase when both sources it claims to summarise are fully cited. This is a link/traceability gap, not a nit.

### Finding 4 — Major
Affected scope: line 8 (destination statement); gap across the whole file.

Scope is stated positively but never negatively. Line 8 names the four slices to port, but there is no non-goals list and no constraints section. The out-of-scope and platform limits exist in the context (wallpaper/Monet is impossible — capability audit line 13; wallpaper colour explicitly out of scope — translation sheet line 88; View Transitions unavailable on the Firefox baseline — line 22 of the target itself), yet the target records the Firefox limitation only as a "point to stress-testing" rather than as a stated non-goal or constraint. A fresh reader cannot tell what is deliberately excluded from the port.

### Finding 5 — Nit
Affected scope: line 3 versus lines 5–6 and context documents.

Link style for the same artifact is inconsistent. Line 3 refers to the map as plain text `lavan8t/retop#18`, while both context documents use `[lavan8t/retop#18](https://github.com/lavan8t/retop/issues/18)`. Minor, but it contributes to the traceability gap in Finding 3.

## Checks that passed

- Heading hierarchy: single H1 at line 1, two H2s at lines 10 and 18, no skipped levels or out-of-order sections.
- Markdown formatting: the two intro bullets (lines 5–6) and the numbered list (lines 20–26) are well-formed and internally consistent. No tables, code blocks, or broken delimiters in scope.
- Links that exist: the two relative links at lines 5–6 point to files present in the workspace.

## Scope note

I did not assess the technical accuracy of the two source reports or of the claims in the target; that is outside a structural audit. I have not modified any file other than this report.
