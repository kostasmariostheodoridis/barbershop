# HTTP API

Fastify listens on loopback. Browser requests use Next.js same-origin routes. Public catalog and booking-context data are used by server-rendered pages, so the browser-facing routes are a subset of the Fastify routes below. Staff endpoints use the session cookie. Private customer appointment endpoints use `Authorization: Bearer <booking token>`.

| Access | Method and Fastify path | Purpose |
| --- | --- | --- |
| Public | `GET /health` | Liveness |
| Public | `GET /api/public/catalog`, `GET /api/public/booking-context` | Active catalog, qualifications and booking policy |
| Public | `GET /api/public/availability` | Slots for service, employee or `any`, and business-local date |
| Public | `POST /api/public/bookings` | Create using request ID, selected instant and expected price and duration |
| Booking token | `GET /api/public/appointment`, `GET /api/public/appointment/reschedule-options` | Read receipt or preview a move |
| Booking token | `POST /api/public/appointment/cancel`, `POST /api/public/appointment/reschedule` | Cancel or move that appointment |
| Staff | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Session lifecycle |
| Employee | `GET /api/employee/appointments` | Own diary by date |
| Owner | `GET /api/admin/access`, `POST /api/admin/employee-account` | Verify role or provision employee access |
| Owner | `GET /api/admin/availability`, `GET /api/admin/appointments`, `POST /api/admin/appointments` | Preview manual slots, read bounded calendar, or create phone/walk-in booking |
| Owner | `GET /api/admin/appointments/:id/reschedule-options` | Preview a move |
| Owner | `POST /api/admin/appointments/:id/{cancel,reschedule,outcome}` | Appointment operations |
| Owner | `GET /api/admin/appointments/events` | SSE calendar revision stream |
| Owner | `GET` and `POST /api/admin/{services,employees,exceptions}`, `PATCH /api/admin/{services,employees,exceptions}/:id` | Catalog, qualifications, and exceptions |
| Owner | `GET /api/admin/schedules`, `PUT /api/admin/schedules/:target` | Read or replace a weekly schedule |
| Owner | `GET /api/admin/customers`, `GET` and `PATCH /api/admin/customers/:id` | Search, history, and contact edits |

Date filters use `YYYY-MM-DD` in the business timezone. Slot instants use ISO 8601. Monetary values are integer euro cents. The calendar accepts `view=day|week|month` and an optional employee UUID. Employee diary responses omit telephone and management tokens. The API returns `401` for missing staff sessions, `403` for forbidden roles or origins, `404` for unavailable resources, `409` for booking or version conflicts, and `429` on rate limits. See shared Zod contracts and Fastify route schemas for precise payload limits.
