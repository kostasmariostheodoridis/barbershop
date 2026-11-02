# Architecture

One canonical codebase, independent single-business installations with separate databases, credentials and secrets. Business settings are database records.

Next.js: public Greek booking interface and dashboard. Fastify: authentication, permissions and authoritative booking engine. PostgreSQL: migrations and database-level overlap protection. Zod: validation. Drizzle ORM with node-postgres handles typed reads; reviewed SQL migrations define the schema. Dependency versions are locked in package-lock.json.

Online and manual bookings share one transactional service. Employee time ranges including buffers must be protected by exclusion constraints. Rescheduling is atomic. Availability considers business and employee hours, qualifications, breaks, closures and booking policies. UTC instants and configurable IANA business timezone; explicit DST tests.

Persistent notification jobs with retries and idempotency; Mailpit locally. SSE dashboard updates with full synchronization after reconnect. Database remains authoritative.

Hashed passwords and booking tokens, revocable sessions, role checks, rate limiting, CSRF protections where applicable, validation and audit records. No secrets in Git.

Client initialization generates fresh secrets, verifies database identity and never copies customer data or live volumes. Folder copying alone does not isolate installations.
