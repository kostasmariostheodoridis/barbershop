# Live owner calendar

The daily owner calendar now refreshes automatically when appointments are created, rescheduled, cancelled or otherwise changed in PostgreSQL. SSE carries only a synchronization revision; it never carries names, phone numbers, private booking tokens or appointment records. The browser reloads its selected day's authoritative protected snapshot.

## How it works

Migration 0013 creates a singleton revision counter. A statement trigger increments it in the same transaction as appointment INSERT/UPDATE/DELETE. Rollback also rolls back the revision. This detects both repository writes and direct database changes. Bigint revisions remain strings over the wire, avoiding JavaScript integer precision loss.

The authenticated API endpoint is `/api/admin/appointments/events`. Each connection checks the database revision and session roughly once per second and pushes a `sync` event when the revision changes. This is SSE push to browsers with lightweight server-side revision polling, not PostgreSQL LISTEN/NOTIFY. No individual change history is stored or replayed. Every connection, including a reconnect with the same Last-Event-ID, receives an initial sync and reloads the full selected day. Missed intermediate events do not cause calendar drift.

A dedicated Next route streams the response without the ordinary JSON proxy's 10-second whole-response timeout. Only connection establishment is bounded by 10 seconds. Disconnects abort upstream fetches; EOF, cancellation and errors remove listeners. Headers disable caching and buffering. A future production reverse proxy must preserve those streaming settings.

## Browser behavior

- One EventSource per visible calendar tab. Hiding the tab closes it; returning or coming online reconnects and refreshes the selected day.
- Native EventSource retries after disconnection. Each reconnect reloads current records rather than replaying incremental edits.
- While the live connection is unavailable, a protected snapshot is retried every 15 seconds. The manual refresh button remains available. Connection/fallback status is visible in Greek.
- Snapshot requests are coalesced: a change during an active fetch queues a follow-up fetch. They cannot finish out of order within the same date. Changing dates aborts the old request and prevents old-date data from replacing the new day.
- Background refresh preserves existing rows and open booking/rescheduling forms. Appointment version checks continue to prevent stale edits. Refreshed snapshot failures display an error while retaining the previous rows.

## Authorization and lifecycle

Only an active owner session can open the stream. Anonymous/employee requests are rejected. Sessions are rechecked on every stream tick, so logout, expiry, deactivation or role removal closes access; an auth event returns the client to login. Both API and proxy reject foreign origins when supplied; the proxy also rejects explicit cross-site fetches. Cookies remain HTTP-only and are not put in URLs.

Each owner has at most four concurrent streams; the process has at most 32. Opening attempts are rate limited. Slow clients are disconnected on backpressure rather than accumulating an unbounded buffer. Heartbeats keep quiet connections active, and streams rotate after five minutes. Pre-close cleanup closes active streams before API shutdown. These limits are process-local and suit the current single-business local demo; distributed limits require production work later.

## Verification

`npm test`: 55 unit/API tests in total, including HTTP streaming tests for anonymous/employee/foreign-origin rejection, revision-only messages, session revocation, reconnect synchronization, concurrent connection limits and shutdown cleanup.

`npm run db:verify-bookings` then `npm run test:booking-http`: the latter starts a separate Next/API pair against the dedicated fictional database. It verifies frontend proxy streaming, a committed public booking update, unchanged revision after rollback, rescheduling while disconnected, reconnect/full calendar synchronization, cancellation and revocation through the real logout route. Streams and test servers are closed afterward. No master bookings are changed.

The ordinary typecheck and production web build also pass. Joint manual UI testing remains scheduled for the end as requested. Weekly view and employee filters are implemented; see calendar-views.md. Next calendar work: monthly view. Personal employee access remains a later milestone.
