# 1. Translate the app UI into extension tokens instead of copying Compose markup

Status: accepted

The retop app is the visual source of truth for the Calendar, Home timeline (including the Live Brief Card and Academic Stat Cards), theming/motion and Dedicated App Calendar sync. The extension is React inside a Shadow DOM with Tailwind v4 and M3E tokens; it has no access to OS wallpaper colours, native haptics or native shared-element transitions, so Compose markup cannot be copied literally. We translate the app's colour roles, type scale, radii, spacing and motion into the extension's existing token system, make every ported surface adaptive and responsive across phone and tablet widths, and honour reduced motion. Where a Compose capability has no web equivalent, the closest web mechanism is used rather than changing the app. The effort is limited to those four slices; the rest of the app's feature set is out of scope.

## Considered Options

- **Pixel-copy Compose markup** — rejected: it cannot run in Shadow DOM and ignores the responsive requirement.
- **Approximate using only existing extension components** — rejected: "exact style" would not be testable.

## Consequences

- Fidelity is judged against the app's current UI through a token translation sheet, not against a screenshot alone.
- New CSS tokens or a small motion utility may be needed where the app uses an expressive capability the extension lacks.
- Calendar sync ownership and OAuth scope are decided in a separate Wayfinder ticket because that change is hard to reverse.
