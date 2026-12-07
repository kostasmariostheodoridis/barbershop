# Barbershop — Appointment Scheduling & Business Management Platform

[![CI](https://github.com/kostasmariostheodoridis/barbershop/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/kostasmariostheodoridis/barbershop/actions/workflows/ci.yml)
![Node.js 24](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-App_Router-000000?logo=nextdotjs)
![Fastify](https://img.shields.io/badge/Fastify-API-202020?logo=fastify)
![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white)

Barbershop is a full-stack scheduling platform for a single barbershop installation. Customers can find and manage appointments, staff can view their own calendars, and the owner can manage the shop from one workspace. The application interface and demo emails are in Greek.

![The owner’s weekly calendar with fictional appointments and employee filters](docs/screenshots/weekly-calendar.png)

*The owner’s weekly view shows appointments, assigned employees, and booking states for the fictional demo shop.*

## The problem

Phone and walk-in bookings compete for the same staff time as online bookings. Service lengths, breaks, leave, and late changes make a calendar alone insufficient to determine what can actually be booked. Barbershop calculates availability from those rules and rechecks the slot inside the database transaction that creates the appointment.

## Features and roles

| Role | Capabilities |
| --- | --- |
| Customer | Browse services and prices, choose a barber or any qualified barber, book without an account, and view, move, or cancel the appointment through a private link. |
| Employee | Sign in and view only their assigned appointments. Customer contact details and private booking tokens are excluded. |
| Owner | Manage services, staff assignments and accounts, schedules, exceptions, customer records and appointment outcomes. Add phone or walk-in bookings and filter a live day, week, or month calendar. |

The booking engine uses shop and employee schedules, breaks, date exceptions, buffers, service duration, and existing occupancy. PostgreSQL prevents overlapping appointments per employee with a GiST exclusion constraint. Transactions recheck availability and commit the appointment, snapshots, and events together. Idempotency keys protect retries, and versions reject stale edits.

The owner calendar receives a revision over Server-Sent Events and fetches the latest authorized snapshot. Appointment events also enqueue confirmation, reschedule, cancellation, and eligible reminder emails for the local Mailpit inbox. The worker uses leases and bounded retries. External delivery has at-least-once semantics.

## Architecture and stack

```mermaid
flowchart LR
    Browser["Browser · customer, employee, owner"] --> Web["Next.js · React"]
    Web -->|"Internal HTTP and SSE proxy"| API["Fastify API"]
    API --> Engine["Temporal booking rules"]
    API --> DB[("PostgreSQL 18")]
    DB --> Worker["Notification worker in API"]
    Worker -->|"Loopback Send API"| Mailpit["Mailpit inbox"]
```

- **Web:** Next.js App Router, React, TypeScript, and Tailwind CSS.
- **API and domain:** Fastify, shared Zod contracts, and the Temporal polyfill.
- **Storage:** PostgreSQL, Drizzle ORM, parameterized SQL, and versioned SQL migrations.
- **Tooling:** Node.js 24, npm workspaces, Vitest, Oxlint, and Docker Compose.

| Directory | Responsibility |
| --- | --- |
| `apps/web` | Pages, interactive forms, and same-origin API proxy |
| `apps/api` | HTTP endpoints, authorization, SSE, and notification worker |
| `packages/booking` | Availability and time calculations |
| `packages/contracts` | Shared validation schemas and types |
| `packages/database` | Repositories, migrations, initialization, and verification scripts |
| `scripts`, `compose.yaml` | Local infrastructure and installation tools |

See the [architecture guide](docs/architecture.md), [booking engine](docs/BOOKING_ENGINE.md), [database guide](docs/database.md), and [API reference](docs/API.md) for request, transaction, and concurrency details.

## Quick start

Use Node.js **24** (the tested patch is in `.nvmrc`), npm with workspace support, and a running Docker Engine with Docker Compose v2 or newer. From a fresh checkout:

```sh
nvm use                 # Optional when Node.js 24 is already active
npm ci
npm run infra:init
npm run infra:up
npm run demo:init
```

`infra:init` creates an ignored `.env` with a unique Compose project and random local secrets. Compose runs PostgreSQL 18 and Mailpit on loopback. `demo:init` applies migrations and creates the fictional catalog, schedules, and the initial owner on a fresh demo database. A second run preserves existing records.

In separate terminals:

```sh
npm run dev:api
npm run dev:web
```

| Surface | Local address |
| --- | --- |
| Public site | [127.0.0.1:3000](http://127.0.0.1:3000) |
| Booking | [127.0.0.1:3000/booking](http://127.0.0.1:3000/booking) |
| Owner sign-in | [127.0.0.1:3000/admin/login](http://127.0.0.1:3000/admin/login) |
| API health | [127.0.0.1:3001/health](http://127.0.0.1:3001/health) |
| Mailpit | [127.0.0.1:58025](http://127.0.0.1:58025) |

Sign in as `owner` using the generated password in `.local/demo-owner/owner-credentials.txt`. Use a fictional address such as `booking@example.invalid` for demo mail. Keep `127.0.0.1` consistent with the configured origin. See [local setup](docs/local-setup.md) for every environment variable, alternate ports, migration commands, and troubleshooting.

Stop the web and API processes with Ctrl+C, then run `npm run infra:stop` to stop this Compose project's services while retaining its data.

## Development and testing

| Command | Scope |
| --- | --- |
| `npm run lint` and `npm run typecheck` | Application, workspaces, and supporting scripts |
| `npm run build` | Next.js production build |
| `npm test` | Booking engine, Fastify API, and React regression tests |
| `npm run test:integration` | Real PostgreSQL and Mailpit with the isolated demo infrastructure running |
| `npm audit` and `npm audit --omit=dev` | Dependency advisory checks |

The [testing guide](docs/TESTING.md) separates automated checks from local Chromium and WebKit verification. The GitHub Actions workflow defines separate quality and integration jobs. It does not publish or deploy the application.

## Security and scope

Staff authentication uses scrypt password hashes, hashed session tokens, HttpOnly cookies, and server-side role checks. Customer appointment links grant access to one booking. Keep those links private. See [security](docs/SECURITY.md) for origin validation, rate limiting, and local secret handling.

Barbershop is a local portfolio demonstration. It supports one business per installation and one service per booking. It has no online payments, customer accounts, automated public holiday import, or production email delivery. See [deployment considerations](docs/DEPLOYMENT.md) for public ingress, live-stream scaling, database recovery, data retention, and provider-side email reconciliation.

## Future improvements

Planned areas include a queue support view for failed jobs, provider-side delivery reconciliation, and operational tooling for backup, recovery, and privacy requests. These are separate from the verified local demo.

## Application Screenshots

All captures come from the running application with fictional records. The interface is shown in Greek.

### Customer Experience

![Public booking form with a selected date and available time slots](docs/screenshots/public-booking.png)

Choose a service, barber, and date. The available times reflect the shop’s schedule and existing appointments.

- [Service catalog](docs/screenshots/service-selection.png) — five services with prices and durations.
- [Appointment selection](docs/screenshots/appointment-selection.png) — a chosen barber, date, and available start time.
- [Booking confirmation](docs/screenshots/booking-confirmation.png) — the receipt and appointment management action.

### Owner Dashboard

- [Daily calendar](docs/screenshots/owner-calendar.png) — live status, employee filter, and appointment cards.
- [Weekly calendar](docs/screenshots/weekly-calendar.png) — appointment activity and status across working days.
- [Owner sign-in](docs/screenshots/owner-login.png) — the blank staff login form.
- [Services](docs/screenshots/services-management.png) and [staff](docs/screenshots/staff-management.png) — active catalog entries and staff assignments.
- [Working hours](docs/screenshots/working-hours.png) and [customer directory](docs/screenshots/customer-management.png) — schedule editing and fictional customer records.

### Employee Workspace

- [Employee diary](docs/screenshots/employee-calendar.png) — appointments assigned to the signed-in employee.

### Mobile Experience

- [Mobile booking](docs/screenshots/mobile-booking.png) — the booking form at a 390 px viewport.
- [Mobile calendar](docs/screenshots/mobile-calendar.png) — owner calendar navigation and appointment cards at the same viewport.

## Author

**Konstantinos Theodoridis** · [GitHub](https://github.com/kostasmariostheodoridis)
