# Coding Standards (Judgement Calls)

Deterministic formatting, typechecks, type-scale floors, M3E main-world wiring, Firefox manifest keys, and antiguard boundaries are enforced automatically by `bun run lt`, `bun run format:check`, and `bun test`. Reviewers should focus on the design judgement calls below:

1. **M3 Expressive Tonal Hierarchy over Box Borders:** Separate surfaces using `--md-sys-color-surface-container*` tonal elevation, generous radii (`rounded-3xl` hero cards, `rounded-2xl` / `rounded-[14px]` rows), and tabular typography (`font-expanded`, `tabular-nums`) rather than `border-2` frames or structural dividers.
2. **Single Source of Truth for Adaptive Navigation:** Share menu and list renderers cleanly between compact desktop rail (`AppNavRail`), mobile bottom bar, and page views rather than maintaining parallel component trees with divergent items or missing icons.
3. **Focused Page Composition:** Keep view entry files (`src/pages/*.tsx`) concise by extracting coherent sections (such as hero carousels, utility strips, or editors) into dedicated components under `src/components/<feature>/`.
4. **Pure HTML Parsers & Schema Safety:** Keep parsers under `src/parsers/` side-effect free (HTML string in -> typed model + `SCHEMA_VERSION` out) and reuse existing `parser-utils` validation/decoding helpers across modules.
5. **Preserve Documentation Integrity:** Keep ADRs ([docs/adr/](docs/adr)) and existing comments current when behavior changes; flag explicit tradeoffs rather than silently overriding prior decisions.
