# Testing

## Fast feedback

```sh
npm ci
npm run lint
npm run typecheck
npm run build
npm test
npm audit
npm audit --omit=dev
```

Vitest covers Temporal availability, API validation and authorization, and React regressions. Booking-engine fixtures cover service fit, buffers, breaks, closures, inactive staff, DST gaps and folds, and midnight boundaries. The React tests cover appointment cancellation feedback and stale customer-history responses. Four existing React effect-state warnings remain visible in lint.

## Database, HTTP and notification integration

Use a fresh, disposable checkout with a unique Compose project and synthetic credentials. Start PostgreSQL and Mailpit as shown in [local setup](local-setup.md), then run `npm run test:integration`. The GitHub workflow executes the same command after readiness checks and `demo:init`.

| Script | Coverage |
| --- | --- |
| `db:verify` | Demo catalog and database integrity constraints |
| `db:verify-services`, `db:verify-employees` | CRUD, assignments, versions, audit and rollback |
| `db:verify-schedules`, `db:verify-exceptions`, `db:verify-availability` | Schedule constraints, exceptions, staff eligibility, breaks, service durations and persisted buffers |
| `db:verify-bookings` | Concurrent same-employee requests, partial overlap, simultaneous different employees, direct SQL exclusion, idempotency, privacy and snapshots |
| `db:verify-calendar`, `db:verify-rescheduling` | Calendar boundaries and DST, conflicting moves, failed-move rollback and owner override |
| `db:verify-notifications`, `db:verify-reminders` | Transactional jobs, leases, retries using a simulated outage, idempotency, and real delivery to the local Mailpit inbox |
| `test:booking-http` | Starts a separate Next/Fastify pair and checks booking, change and cancellation, protected SSE, rollback, reconnection and session revocation with PostgreSQL |
| `db:verify-employee-access` | Employee scope, private-field omission, owner-only provisioning, session revocation and inactive employee behavior |

The runner creates a new fictional booking database with `db:verify-bookings` before dependent scripts. Verification scripts either roll their fixtures back or write to that separate database. Use the full command for repeat runs so a fresh booking fixture is created each time. The demo Compose volume and synthetic messages remain after a local stop. Never run these scripts against real customer data.

## Browser verification

The portfolio demo was manually exercised against PostgreSQL in Chromium and WebKit. Checks covered booking time and UTC agreement, rescheduling, cancellation and a 390 px viewport. Chromium also covered the owner screens, restricted employee diary and calendar synchronization in independent contexts. GitHub CI runs the HTTP stream verification. It does not launch browsers or claim browser coverage from that script.
