# Translation sheet — app UI to extension web tokens

Read-only research for Wayfinder tickets [#19](https://github.com/lavan8t/retop/issues/19) and [#20](https://github.com/lavan8t/retop/issues/20). Abbreviations: `app/` = `/home/lavan/Documents/projects/retop-app/android/app/src/main/java/com/kd/retop/ui`; `ext/` = `/home/lavan/Documents/projects/retop/src`. All extension `--md-sys-color-*` roles are injected at runtime by `applyTheme()` (`ext/utils/settings-store.ts:288-335`); semantic aliases live in `ext/styles/tokens.css:13-61`.

## 1. Colour roles

| Compose role (app cite) | Extension token today | Status |
|---|---|---|
| `primary` / `onPrimary` — today cell `app/calendar/CalendarScreen.kt:1384`, popup 1737 | `--md-sys-color-primary` / `--md-sys-color-on-primary`; aliases `--accent-base`, `--text-inverse` (`tokens.css:13,45`) | exact |
| `primaryContainer` / `onPrimaryContainer` — instructional cell 1388, popup 1740 | `--md-sys-color-primary-container` / `--md-sys-color-on-primary-container`; `--bg-primary-container`, `--text-on-primary-container` (`tokens.css:17-24`) | exact |
| `secondaryContainer` / `onSecondaryContainer` — event cell 1389, exam-start chip `SharedTimelineFeed.kt:742` | `--md-sys-color-secondary-container` / `--md-sys-color-on-secondary-container` | exact |
| `tertiaryContainer` / `onTertiaryContainer` — exam/leave cell 1386-1387, today timeline circle `SharedTimelineFeed.kt:567`, EXAM brief `LiveBriefCard.kt:93` | `--md-sys-color-tertiary-container` / `--md-sys-color-on-tertiary-container`; `--color-purple` (`tokens.css:53`) | exact |
| `errorContainer` / `onErrorContainer`, `error` — holiday cell 1385, holiday text `SharedTimelineFeed.kt:614` | `--md-sys-color-error-container` / `--md-sys-color-on-error-container`, `--md-sys-color-error`; `--color-error` (`tokens.css:51`) | exact |
| `surfaceVariant` / `onSurfaceVariant` — default cell 1390, card chips `CalendarEventCard.kt:137,191` | `--md-sys-color-surface-variant` / `--md-sys-color-on-surface-variant` → `--bg-surface`, `--text-muted` (`tokens.css:16,39`) | exact |
| `surface` / `surfaceContainerHighest` — DA chip `CalendarEventCard.kt:191,263` | `--md-sys-color-surface`, `--md-sys-color-surface-container-highest` (`settings-store.ts:307,322`) | exact |
| `onSurface` / `onBackground` | `--md-sys-color-on-surface`, `--md-sys-color-on-background` → `--text-main` (`tokens.css:38`) | exact |
| `outline` / `outline-variant` | `--border-main` / `--border-dim` (`tokens.css:30-37`; AMOLED overrides `settings-store.ts:346-347`) | exact role, computed alpha |
| `Color.Transparent` selected cell (1394), empty cell (1390) | **NO token** — literal `transparent` | gap |
| Alpha copies: `onSurfaceVariant@65%` (1390), `tertiaryContainer@55%` (`SharedTimelineFeed.kt:662`), watermark `@20/22%`, badge `@14%`, muted `@80/82%`, progress track `@22%` (`LiveBriefCard.kt:95-130,346`) | **NO named token** — use `color-mix(in srgb, var(--md-sys-color-…) 20%, transparent)` (precedent `tokens.css:25-44`) | gap; mechanical |
| `surfaceTint = Transparent` (`Theme.kt:237`) | **NO equivalent** | gap |
| `LocalAttendanceColorRoles` (`Theme.kt:600`, used `CalendarEventCard.kt:221`) | `--att-safe/warn/danger` + `-container` (`settings-store.ts:350-370`) | approximate (M3 success/warning seeds, not app roles) |

## 2. Type scale

Extension font-size variables are plain `:root` properties (`tokens.css:4-11`), not `@theme` tokens, so use `text-(--font-size-body)` or `font-size: var(…)`, not `text-body`.

| Compose style (`Theme.kt:415-510`, `Type.kt:52-105`) | Extension |
|---|---|
| `titleLarge` 20/26 (day number 1440, brief title 254) | no exact: `text-(--font-size-title)` = 18px or `text-[20px]`; M3E title-large not mapped (`m3e-tokens.css:19-26`) |
| `titleMedium` 16/22 (`CalendarEventCard.kt:102`) | `text-(--font-size-title)` 18px (`tokens.css:5`) — 2px off |
| `bodyLarge` 15/22 (`GoogleCalendarSyncScreen.kt:142`) | `text-(--font-size-card-title)` 15px (`tokens.css:6`) |
| `bodyMedium` 14/20 (`SharedTimelineFeed.kt:575`) | `text-(--font-size-body)` (`tokens.css:8`) exact |
| `bodySmall`, `labelMedium` 12/16 (`SharedTimelineFeed.kt:584,639`) | `text-(--font-size-caption)` (`tokens.css:9`) exact; `--md-sys-typescale-label-medium-font-size` (`m3e-tokens.css:23`) |
| `labelSmall` 11/16 (1474, 515) | `text-(--font-size-badge)` (`tokens.css:10`) exact |
| brief hero metric 24sp / 20sp (`LiveBriefCard.kt:239-240,399`) | `text-(--font-size-header)` 24px (`tokens.css:4`) or `text-[20px]` |
| `micro` 9, `caption` 10, `compact` 13, `subtitle` 17, `displayXl` 36, `displayHero` 48, `pico` 4 | **NO tokens** (extension floor is 11px); use `text-[9px]…` arbitrary |
| Font families `GoogleSansFlex` / Expanded / Title (`Theme.kt:416-418`) | `--font-sans`, `--font-expanded`, both same family (`input.css:9-10`); **no Title family**. Apply `font-variation-settings` inline: brief badge `wdth151/wght700/ROND100/slnt-10` exists (`tokens.css:161-175`); stat-card `wdth30/wght950`, `wdth55/wght700`, `wdth140/wght900`, `wdth115/wght700` (`AcademicStatCardsColumn.kt:70-104`) have no token. |

## 3. Shapes and dimensions

`1dp ≈ 1px = 0.0625rem`; rem scales with `fontScale` (`settings-store.ts:372-374`), px does not. No `--radius-*` or `--space-*` tokens exist.

| `Radii`/`Dimens` dp | px / rem | Use |
|---|---|---|
| r4 / space4 | 4 / .25rem | Tailwind `rounded-sm`, `p-1` |
| r6 / space6 | 6 / .375rem | `rounded-md`, `p-1.5` |
| r8 / space8 | 8 / .5rem | `rounded-lg`, `p-2` |
| r12 / space12 | 12 / .75rem | `rounded-xl`, `p-3` |
| r14 / space14 | 14 / .875rem | `rounded-[14px]`, `p-3.5` |
| r16 / space16 | 16 / 1rem | `rounded-2xl`, `p-4` |
| r20 / space20 | 20 / 1.25rem | `rounded-[20px]`, `p-5` |
| r24 | 24 / 1.5rem | `rounded-3xl` |
| r28 / space32 | 28 / 1.75rem; 32 / 2rem | `rounded-[28px]`; `rounded-4xl`, `p-8` |
| space2 / space10 / space18 / space24 | 2/10/18/24 px | `p-0.5`, `p-2.5`, `p-[18px]`, `p-6` |

Source: `Dimens.kt:19-105`. M3E/Material-Web shape and motion tokens are deliberately left at defaults (`m3e-tokens.css:12-15`, `material-web-tokens.css:11-12`).

## 4. Component geometry

- **Calendar day cell** — `fillMaxWidth + aspectRatio(1f)` (1415-1418), 7 columns with 4dp gap (1239-1242); today always `CircleShape` (1347, `CalendarTileConnect.kt:84`), others outer r16 / inner r4 per connection (`CalendarTileConnect.kt:67-91`); selected fill transparent (1394), dim bg 25% / text 35% (1394-1395); badge min 16dp, top-end 2dp (1461-1485), "Quiz/Moved" bottom-start 3dp (1494-1499).
- **Home day circle** — 36dp column, 32dp circle, 2dp top pad, 10dp row gap (`SharedTimelineFeed.kt:548-565`); today `tertiaryContainer` (567) with 14sp bold number (572-578).
- **Live Brief Card** — height 172dp (141), r24 (157), padding 20h/18v (246), watermark 116dp offset +18/-18 rotated -18° (211-229); hero 24/20sp black tabular (239-240, 399-405); pill badge `micro` 9sp, 6dp/2dp padding (498-519); ongoing class wavy progress full-width + 12/13sp labels (337-383). Modal expands to r28, `fillMaxWidth(.92f)`, max 440dp, 22dp padding, 170dp watermark at +28/-24 @16% (`LiveBriefActionModal.kt:121,160-208`).
- **Pager peek** — card width `(screen−32)*.88` <380dp, `(screen−40)*.90` <600dp, else `min((screen−60)*.70, 440dp)`; 12dp page spacing, 20dp content padding (`DashboardLiveBriefCarousel.kt:49-71`).
- **Academic Stat Cards** — same 172dp height, 8h/20v padding (132); 32sp condensed number + 14sp label, 24sp wide credits + 15sp label (`AcademicStatCardsColumn.kt:70-104,159-280`); left/right order flips at CGPA ≥9 (48-67).
- **Calendar sync UI** — grouped items outer16/inner4 with 2dp gap (`GoogleCalendarSyncScreen.kt:175-186`, `Theme.kt:391-413`), 20dp gutters/16dp section gaps (130-136), r16 error banner (156), switch + full-width tonal button (209-253).

## 5. Motion

| App animation | Web mechanism |
|---|---|
| `RetopMotion.spatial()` shared-element tile↔popup and card↔modal (`CalendarScreen.kt:1399-1406,1763-1770`; `LiveBriefCard.kt:159-188`; `LiveBriefActionModal.kt:123-152`) | View Transitions API `document.startViewTransition()` + `view-transition-name` on container/title/badge; `::view-transition-*` timing via `--duration-host` 300ms (`input.css:18`). No existing usage in `ext/`; JS `matchMedia('(prefers-reduced-motion: reduce)')` guard required — the CSS reduce rule (`input.css:64-79`) does not cover View Transitions. |
| Tile/popup content alpha (`CalendarScreen.kt:1409-1413,1773-1777`) | CSS opacity `transition` with `--duration-fast/--duration-normal`, `--easing-standard` (`input.css:15,27`); global reduce rule covers it. |
| Popup drag-dismiss + velocity snapback (`CalendarScreen.kt:1703-1730`) | Pointer events + WAAPI/JS FLIP `animate()` with `--easing-overshoot` (`input.css:28`); guard with reduced motion. |
| Card↔modal, accordion `expandVertically` + 180° arrow (`LiveBriefActionModal.kt:608-663`) | CSS grid-rows `0fr→1fr` + `rotate(180deg)`, `--duration-slow`; covered by reduce rule. |
| Pager swipe (`DashboardLiveBriefCarousel.kt:63-71`) | `overflow-x-auto snap-x snap-mandatory` (pattern at `ext/pages/home.tsx:439`); no animation to disable. |
| Sync banners `fadeIn/fadeOut` (`GoogleCalendarSyncScreen.kt:149-152,235-261`) | `animate-fade-in-150` / `animate-fade-out-150` (`ext/utils/motion.ts:6-7`, `input.css:209-215`). |
| `tactilePressRelease` (`LiveBriefCard.kt:198`, `AcademicStatCardsColumn.kt:149,203,258`) | `.press-spring` / `active:scale-95` (`input.css:217-224`); haptics impossible per ADR 0001. |
| Wavy progress (`LiveBriefCard.kt:342-348`) | SVG/CSS mask bar; `--duration-progress` 1.2s (`input.css:20`) for indeterminate shimmer. |

App timings 200-500ms (`Theme.kt:299-306`) versus extension 30-300ms (`input.css:13-18`, scaled by `--anim-scale`, `settings-store.ts:376-385`): reuse `--duration-host` for spatial transitions and accept shorter effect durations.

## 6. Conflicts with ADR 0001 and `p1-home.png`

1. `m3e-tokens.css:12-15` and `material-web-tokens.css:11-12` claim there is no radius token; the app now has `Radii.r4…r32` (`Dimens.kt:70-105`) and uses r24/r28/r16/r14. ADR `docs/adr/0001…:14-15` expects a token translation; shape is currently unported.
2. The screenshot's today circle is a filled olive circle; the app uses `tertiaryContainer` (`SharedTimelineFeed.kt:567`), but `ext/components/home/LazyCalendarDay.tsx:236-247` uses `accent-base`/`text-inverse` at 28/40px instead of 32dp/`tertiaryContainer`.
3. Calendar classification priority and connected group radii (`CalendarScreen.kt:1383-1395`, `CalendarTileConnect.kt:17-26,67-91`) disagree with `ext/pages/calendar.tsx:186-190,577-628`, which uses user-picked `classBg/eventBg/holidayBg`, fixed rounded-xl/2xl/3xl, today ring plus accent number (611-615), and no connections.
4. ADR `docs/adr/0001…:5` requires Live Brief Card and Academic Stat Cards; the extension carousel is attendance/assignments with borders and shadows (`ext/pages/home.tsx:435-497`; `ext/components/home/SolidStatCard.tsx:13-27`) and has no Live Brief component. The screenshot's VTOP/Circles/Chota Dhobi row exists in the app (`DashboardScreen.kt:1773-1781`) but not in the extension home.
5. Defaults differ: app `accentColor = "Blue"` (`Theme.kt:550`), extension `"orange"` plus dark (`settings-store.ts:65-70`), screenshot yellow/olive. Port roles, not screenshot literals. App wallpaper dynamic colour (`Theme.kt:574-578`) is explicitly out of scope per ADR 0001.
6. Sync UI grouped shape outer16/inner4 (`GoogleCalendarSyncScreen.kt:175-186`) is absent from `ext/components/SyncManager.tsx:268-340`; `--md-sys-shape-*` and `--md-sys-motion-*` remain M3 defaults.
