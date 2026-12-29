# retop Agent Pointers

- **Architecture, security boundaries & invariants:** Read [architecture.md](docs/wiki/architecture.md) and [known-issues.md](docs/agents/known-issues.md) before editing extension lifecycles or VTOP bridges.
- **Adding a VTOP page or parser:** Wire `ViewType` ([vtop.ts](src/types/vtop.ts)), `VALID_VIEWS` / `NAV_DESTINATIONS` / `PAGE_REFRESH_EVENTS` ([routes.ts](src/utils/routes.ts)), and `ParserModuleId` ([version.ts](src/parsers/version.ts)) together; parsers accept HTML and return typed data cleanly without touching DOM/network globals.
- **Desktop / KMP UI parity:** Read [app-style-translation-sheet.md](docs/research/app-style-translation-sheet.md). Locate files inside sibling `../retop-app` (`android/composeApp/src/`) using `find`/`rg` before reading paths.
- **Firefox & Antiguard boundaries:** Consult [dark-theme.md](docs/agents/dark-theme.md), [manifest.firefox.json](manifest.firefox.json), [antiguard.test.ts](src/utils/__tests__/antiguard.test.ts), and [firefoxCompat.test.ts](src/utils/__tests__/firefoxCompat.test.ts). Keep `#retop-host` isolated (`mode: 'closed'`), omit Chrome-only `oauth2` from `manifest.firefox.json`, and run `bun run build` before testing `dist/`.
- **Live & offline browser verification:** Run `bun run verify:browser -- --browser=firefox` (offline BiDi mock harness in [verify-browser.ts](scripts/verify-browser.ts)) to assert mount + zero extension errors before packaging `.xpi`/`.crx`.
- **Domain terminology & decisions:** Consult [domain.md](docs/agents/domain.md) and [docs/adr/](docs/adr).
- **Review standards:** Consult [CODING_STANDARDS.md](CODING_STANDARDS.md) when reviewing diffs.
- **Committing on `main`:** User git config enforces GPG signing (`commit.gpgsign=true`); request the passphrase via `request_secret` (`delivery: "file"`) in headless sessions before `git commit`.
