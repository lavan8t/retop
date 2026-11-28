# M3E component API notes (course-page revamp)

Fetched from the M3E MCP on 28 Nov 2026. This is a context pointer for implementation agents; do not treat it as a spec.

## Availability in this repo

- `package.json` has `@m3e/web` only (no `@m3e/react`). Use custom-element JSX tags already declared in `src/types/m3e.d.ts`, following the existing usage pattern in `src/utils/m3e.ts` and registered in `src/m3e-direct.ts`.
- Already registered: `theme`, `button`, `button-group`, `icon-button`, `icon`, `list`, `card`, `badge`, `chips`, `switch`, `checkbox`, `dialog`, `snackbar`, `progress-indicator`, `nav-rail`, `nav-bar`, `fab`, `tabs`, `form-field`, `select`, `option`, `tooltip`, `split-pane`, `paginator`.
- Additional tags exist in the catalog if needed: `m3e-heading`, `m3e-divider`, `m3e-chip`, `m3e-tab`, `m3e-tab-panel`, `m3e-linear-progress-indicator`, `m3e-collapsible`, `m3e-expansion-panel`, `m3e-expansion-header`, `m3e-assist-chip`, `m3e-filter-chip`, `m3e-filter-chip-set`, `m3e-content-pane`, `m3e-elevation`.

## React wrapper reference (not installed here)

`import { M3eCard } from "@m3e/react/card"` etc. Event props are `onClick`, `onChange`, `onToggle`, `onInput`. Properties map to camelCase props; ref forwards to the element. In this repo, bind events imperatively via refs where the existing code does so; do not add a new dependency.

## Component essentials

- **m3e-card** — `import "@m3e/web/card"`. `variant`: `filled` (default), `outlined`, `elevated`; `actionable`, `inline`, `orientation`. Slots: `header`, `content`, `actions`, `footer`, default.
- **m3e-list / m3e-list-item** — `import "@m3e/web/list"`. List `variant: "standard" | ...`. List-item slots: default, `leading`, `overline`, `supporting-text`, `trailing`. Theme via `--m3e-list-*` / `--m3e-list-item-*` custom properties. No React events on list item; put an `m3e-button` or `m3e-icon-button` in the `trailing` slot for actions.
- **m3e-button** — `variant`: `filled`, `tonal`, `elevated`, `outlined`, `text`; `disabled`, `disabled-interactive`. Events: `click`, `input`, `change`.
- **m3e-icon-button** — `variant`: `filled`, `tonal`, `outlined`, `standard`.
- **m3e-select / m3e-option** — `import "@m3e/web/select"` and `"@m3e/web/option"`. `m3e-select` attributes: `value`, `disabled`, `multi`, `required`, `name`, `panel-class`; events `change`, `toggle`. `m3e-option` attributes: `value`, `selected`, `disabled`, `highlight-mode`, `term`.
- **m3e-chip** — `variant`: `outlined` (default), `elevated`; slots default, `icon`, `trailing-icon`.
- **m3e-divider** — `inset`, `inset-start`, `inset-end`, `vertical`; CSS `--m3e-divider-*`.
- **m3e-linear-progress-indicator** — `mode`: `determinate`, `indeterminate`, `buffer`, `query`; `value`, `max`, `buffer-value`, `variant`.
- **m3e-heading** — `variant`: `display`, `headline`, `title`, `label`; `size`, `level`, `emphasized`. Uses M3 typographic tokens.
- **m3e-tabs / m3e-tab / m3e-tab-panel** — registered via `@m3e/web/tabs`.

## Theme

M3E reads `--md-sys-color-*` / `--md-sys-typescale-*` written by `applyTheme()` in `src/utils/settings-store.ts`. Do not hand-pick colours; use tokens or M3E variants.
