# App-parity research findings

This document is the review target for the Wayfinder map `lavan8t/retop#18`. It brings together two research reports written before any implementation:

- [App style translation sheet](./app-style-translation-sheet.md) — what the app's current UI uses, and which extension token or web mechanism can carry each part.
- [Extension capability audit](./extension-capability-audit.md) — what the extension already has, and what it cannot do today.

The map's destination is to port four slices from the Android app into the browser extension: the Calendar screen, the Home timeline (including the Live Brief Card and Academic Stat Cards), theming and motion, and Google Calendar sync. Every ported surface must work across phone and tablet widths and must respect reduced motion.

## What the reports establish

The extension already has all the Material 3 colour roles it needs. They are generated from one chosen accent colour and written into CSS variables at runtime. The app's roles map onto them directly. The gaps are in radii, a few small type sizes, alpha tints, and motion: the app uses expressive spring motion and shared-element transitions, while the extension has simple crossfades and no shared-element code.

Google Calendar sync is the largest gap. The extension asks only for permission to write events, writes to the user's main calendar, and lets Google assign event IDs. The app's accepted design uses a separate calendar owned by Retop, fixed event IDs, a start date for syncing, and a rule that Retop wins any conflict. Getting there needs a wider permission, user re-consent, new stored data, and a one-time cleanup of old events. That decision is hard to reverse.

Four app ideas have no stored form in the extension yet: App Events, Class Overrides, Merged Class Slots, and multi-semester timeline continuity. Adding them means new storage and parsing, not only new screens.

## Points that need stress-testing

1. The app working tree is uncommitted and differs from both the accepted decision documents and the saved screenshot. The reports disagree about which reference wins.
2. "Exact style" is being translated into a different toolkit. Some Compose details, such as wallpaper colours and haptics, cannot exist in a browser extension.
3. Firefox is supported by the extension but does not support the View Transitions API, so a second motion path is needed.
4. The app's calendar day cells use connected shapes and a popup with drag-to-dismiss. The extension's day cells are plain coloured boxes with a tooltip. The reports do not yet say whether the popup behaviour is part of the port.
5. The Live Brief Card needs seven states. Several depend on data the extension does not have, and the reports do not settle the fallback behaviour.
6. The second research report says one unchecked item in the calendar sync agreement is already satisfied. The first report does not address it.
7. Neither report proposes a test strategy for visual fidelity, responsive breakpoints, or the sync rewrite.
