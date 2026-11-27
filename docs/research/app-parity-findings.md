# App-parity research findings

**Status:** research input to the Wayfinder map `lavan8t/retop#18`, not an implementation plan. The executable spec and implementation are recorded on that map and in ticket `lavan8t/retop#27`.

This document brings together two research reports written before any implementation:

- [App style translation sheet](./app-style-translation-sheet.md) — what the app's current UI uses, and which extension token or web mechanism can carry each part.
- [Extension capability audit](./extension-capability-audit.md) — what the extension already has, and what it cannot do today.

"Wayfinder" is a planning method that charts decisions as issues on the repo's tracker before work starts. The map's scope is to port four surfaces from the Android app into the browser extension: the Calendar screen, the Home timeline (including the Live Brief Card and Academic Stat Cards), theming and motion, and Google Calendar sync behaviour where it does not require a destructive change.

## Canonical references and scope boundary

- **Fidelity rule:** [ADR 0001](../adr/0001-translate-app-ui-into-extension-tokens.md) governs. Fidelity is judged against the stored [translation sheet](./app-style-translation-sheet.md), not against `p1-home.png`, which is illustrative only. The app working tree is uncommitted and is not a separate authority.
- **Smallest shippable unit:** the four surfaces rendered against existing storage and the existing Google Calendar write path.
- **Explicitly out of this effort:** App Events, Quiz Placement, Merged Class Slots, Class Overrides, multi-semester timeline continuity, academic leave, peer-calendar selection, the Dedicated App Calendar rewrite, shared-element motion, haptics, wallpaper colours, and the rest of the app's feature set.
- **Alternatives considered:** pixel-copying Compose markup and approximating with existing components were rejected in ADR 0001. For sync, the alternative to the rewrite is keeping the current write-only `calendars/primary/events` path; the rewrite itself is a separately approved decision because of the conflict below.

## What the reports establish

The extension generates the standard M3 colour roles at runtime from one seed accent, and most app roles map directly. The translation sheet lists four exceptions: no token for transparent fills, no named alpha tints, no `surfaceTint` equivalent, and attendance roles that only approximate the app's roles. It also lists ten type sizes without tokens, no Title font family, no radius or space tokens, and component geometry the extension lacks — the Live Brief Card and Academic Stat Cards do not exist in `src/`. The remaining fidelity gap is token work plus two new components, not a rebuild of the colour system.

Motion in the extension is crossfades plus a home-item stagger; there is no shared-element code. The app uses spring-based spatial transitions. The declared Firefox baseline (142) lacks same-document View Transitions, though later Firefox versions may support them; that claim needs verification against current browser documentation before it is relied on.

Google Calendar sync currently requests only `calendar.events`, writes to `calendars/primary/events` and uses server-assigned event IDs. The app's accepted design in ADR 0013 uses a Retop-owned dedicated calendar, deterministic IDs, a sync anchor date and one-way reconciliation. The current [calendar sync agreement](/home/lavan/Documents/projects/retop-app/docs/CALENDAR_SYNC_AGREEMENT.md) forbids `extendedProperties` in the payload while ADR 0013 requires them; the extension keeps the agreement's path until a separate decision resolves the conflict. This matters because the rewrite includes deleting old events from the primary calendar, reverting user edits made in Google Calendar and broadening to a restricted OAuth scope with re-consent from a non-interactive token flow.

Four app concepts — App Event, Class Override, Merged Class Slot and Timeline Continuity — have no stored form in the extension, and the capability audit also lists academic leave and peer-calendar selection. None is in this map's scope.

## Architecture and reuse

Existing pieces to reuse: `applyTheme()` and `--md-sys-color-*`, motion helpers and the global reduced-motion rule, `LazyCalendarDay`, `SolidStatCard`, `SyncManager`, the snap-x pager on Home, ICS adjacent-block merging and `semesterContinuity.ts`. Genuinely new pieces are a few CSS tokens, two Home components (Live Brief Card and Academic Stat Cards), and a resolver for the card states. Sync storage is unchanged in this map.

## Acceptance checks

- Token and colour-role assertions for the values listed in the translation sheet.
- One responsive check per ported surface using 88% below 380dp, 90% below 600dp and min(70%, 440dp) above 600dp.
- One reduced-motion assertion per new animation; reuse the existing global rule.
- Unit tests for the Live Brief state resolver, including the All Clear fallback.
- Deterministic-ID and diff tests belong to the separate sync decision, not this map.

## Resolved points from the original review

- The two research reports do not disagree on reference precedence: the translation sheet says "port roles, not screenshot literals" and the capability audit takes no position. The real problem was an unpinned app tree; the stored sheet is now the pin.
- The Live Brief Card has seven states — Ongoing Class, Assignment Due Today, Upcoming Class, Upcoming Exam, Future Assignment, Holiday and All Clear — enumerated in the app's `AcademicPriorityResolver.kt:19-123`; the two reports did not enumerate them.
- The popup mechanism is documented in the translation sheet (pointer events plus WAAPI/FLIP); only its inclusion in this map was undecided, and it is now out of scope.
- The stale checkbox at `CALENDAR_SYNC_AGREEMENT.md:88` is satisfied for description order and the extension's own ID namespace, but the agreement as a whole is governed for the extension until the separate sync decision is made.
