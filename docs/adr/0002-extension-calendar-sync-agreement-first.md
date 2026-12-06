# 2. Extension calendar sync follows the agreement-first dedicated calendar

Status: Accepted

Date: 2026-12-06

Resolves issue #28: https://github.com/lavan8t/retop/issues/28. Deferred from issue #24 (https://github.com/lavan8t/retop/issues/24), which kept the write-only `calendar.events` path to `calendars/primary/events` and authorised no scope change and no deletion. This ADR records the decision only: the sync rewrite is a separate effort, and **no destructive operation is authorised until this decision is recorded**.

## Context

The extension currently writes classes, exams and academic events to `calendars/primary/events` with the `https://www.googleapis.com/auth/calendar.events` scope (`src/utils/google-calendar.ts`: `GOOGLE_CALENDAR_SCOPE`, `GOOGLE_CALENDAR_EVENTS_URL`; `manifest.json` and `manifest.firefox.json`: `oauth2.scopes`, both still carrying a `REPLACE-ME` client id). `src/background.ts` obtains a cached token non-interactively for `GOOGLE_CALENDAR_SYNC` and keeps a global account key (`GCAL_ACCOUNT_KEY`) plus regNo-only ID map/hash keys (`gcalIdMapKey`, `gcalHashKey`).

Two documents now conflict:

- `retop-app/docs/CALENDAR_SYNC_AGREEMENT.md` (sibling repo `/home/lavan/Documents/projects/retop-app`, §4 payload rules) forbids `extendedProperties`; the local snapshot `scratch/agent-link/calendar-sync-agreement.md` carries the same rule and the older primary-calendar wording.
- `retop-app/docs/adr/0013-authoritative-one-way-dedicated-app-calendar.md` (same sibling repo, decision 3) requires `extendedProperties.private` (`retopManaged`, `retopEventId`, content hash) and authoritative reconciliation: revert external edits and delete rogue events in the dedicated calendar. Decision 4 deletes the whole calendar on unlink. That behaviour is hard to reverse and is not accepted here.

The extension must follow the agreement where the two differ, and must not adopt ADR 0013's destructive semantics. The scope upgrade and any one-time deletion are hard to reverse, hence this decision before any code.

## Decision

1. **Agreement-first dedicated calendar (Option B).** Use deterministic IDs and an owned-ID map, `regNo`+email-scoped storage, a `syncAnchorDate`, and a reversible unlink. No `extendedProperties` anywhere. Never read, modify, revert or delete an event outside our deterministic owned-ID map; do not implement ADR 0013's authoritative "revert external edits / delete rogue events" behaviour.
2. **`syncAnchorDate`** defaults to the date of the first successful sync. No historical backfill: only current and next semester populate the calendar.
3. **Scope and consent.** Replace `calendar.events` with the restricted full `https://www.googleapis.com/auth/calendar` scope, verify the OAuth client id in both manifests is not a placeholder, and force a one-time interactive re-consent from the non-interactive token flow, invalidating cached tokens.
4. **Unlink** resets only the `regNo`+email-scoped keys and the cached token. It leaves the dedicated calendar and its events untouched and is fully reversible.
5. **One-time legacy cleanup** in `calendars/primary/events`: show an explicit confirmation stating the *count* of matching events (not each event). On acceptance, delete only events whose IDs are in our owned legacy map; never touch other primary events.
6. **Storage migration:** on first access, best-effort migrate existing regNo-keyed ID maps/hash and the global email into `regNo`+email-scoped keys. If ambiguous or incomplete, discard the old state and do a clean resync from the anchor date.
7. **Failure policy:** abort on OAuth/scope failure, calendar creation failure or calendar listing failure. Log and continue on per-event conflicts, `409`s and deletes, with a final failed-ops summary; failed operations are retried on the next sync.

## Consequences

- The dedicated calendar may be discovered/created; it is not deleted by unlink, and no primary-calendar event outside the owned map is ever written or removed.
- No `extendedProperties`, no reconciliation listing that reverts user edits, no rogue-event deletion, and no calendar deletion on unlink. This explicitly rules out ADR 0013's authoritative one-way semantics for this extension.
- Legacy cleanup is the single exception that permits deletion, gated by a counted confirmation and bounded by the legacy owned-ID map. It must not repeat once done.
- Users must re-consent once for the full scope; unverified-OAuth warnings are expected for private builds (`GOOGLE_CALENDAR.md`).
- Skipped failed ops mean a sync can finish with a partial result; the hash advances only when zero operations failed so the next sync replays them.

## Implementation plan / handoff

Independent tickets, in any order; none is authorised before this ADR is recorded. Paths are relative to this repo root unless absolute.

- [ ] **Scope, manifests and re-consent** — `manifest.json`, `manifest.firefox.json`, `GOOGLE_CALENDAR.md`, `src/background.ts` (`getGoogleAccessToken`, `googleCalendarConnectHandler`), `src/utils/google-calendar.ts` (`GOOGLE_CALENDAR_SCOPE`). Accept: full `calendar` scope in both manifests, non-placeholder client id check, one-time interactive re-consent from the non-interactive flow with cached tokens invalidated; abort on scope failure.
- [ ] **Deterministic IDs and 409→PATCH** — `src/utils/google-calendar.ts` (`requestBody`, `send`, `executePlan`, `planSync`, `persistSyncResult`, `computeSourceHash`). Accept: ID is `retop` + first 40 hex chars of SHA-256 over `<regNo>|<vtopEventId>` using only `[a-v0-9]`; POST sends the `id`; a `409` becomes PATCH on the same ID; no `extendedProperties`; hash saved only on zero failures.
- [ ] **Scoped storage and migration** — `src/background.ts` (`gcalStorageGet`, `gcalStorageSet`, `googleCalendarSyncHandler`), `src/utils/google-calendar.ts` (key helpers). Accept: keys scoped by `regNo`+email; best-effort one-time migration of legacy regNo-keyed map/hash and global `GCAL_ACCOUNT_KEY`; ambiguous/incomplete state is discarded and triggers a clean resync from the anchor date.
- [ ] **Dedicated calendar and anchor** — `src/utils/google-calendar.ts` (calendar list/create + events URL), `src/background.ts` (`googleCalendarSyncHandler`). Accept: `Retop (<regNo>)` in `Asia/Kolkata` with `retop-regno:<regNo>` description, reused after rename; anchor defaults to first successful sync date; only current and next semester, no backfill; abort on create/list failure.
- [ ] **Confirmed one-time legacy cleanup** — `src/background.ts` (new action handler), `src/components/settings/SyncSection.tsx`, `src/pages/settings.tsx`. Accept: confirmation shows the count of matching primary events only; on acceptance delete only IDs in the legacy owned map; set a done flag; log failures and continue.
- [ ] **Unlink UI** — `src/components/settings/SyncSection.tsx`, `src/pages/settings.tsx`, `src/background.ts` (new action handler). Accept: clears `regNo`+email-scoped keys and cached token only; dedicated calendar and events remain; re-linking is a clean fresh scope.
- [ ] **Non-blocking logging and tests** — `src/utils/google-calendar.ts` (`executePlan`), `src/utils/__tests__/googleCalendar.test.ts`, `src/utils/__tests__/googleCalendarSync.test.ts`. Accept: per-event conflicts/`409`s/delete failures logged with a final failed-ops summary and retried next sync; tests cover no `extendedProperties`, owned-ID-only deletes, deterministic 409→PATCH, anchor/no-backfill, migration fallback and reversible unlink.
