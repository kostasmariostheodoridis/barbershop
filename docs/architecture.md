# System architecture

Barbershop runs as a single installation. The public browser communicates with Next.js, which renders pages and proxies a bounded set of same-origin API routes. Fastify binds to loopback and owns authentication, business rules, database access, and notification processing. It checks the configured installation ID before accepting traffic.

```mermaid
flowchart TD
    Root["npm workspaces"]
    Root --- Web["apps/web · Next.js and React"]
    Root --- API["apps/api · Fastify and worker"]
    Root --- C["packages/contracts · Zod"]
    Root --- B["packages/booking · Temporal"]
    Root --- D["packages/database · pg and Drizzle"]
    Web --> C
    API --> C
    API --> D
    D --> B
    D --> C
    B --> C
```

API requests are validated with shared contracts. Availability is derived from recurring schedules, exceptions, qualifications, and occupied intervals. A PostgreSQL transaction rechecks the requested slot before writes. The database also enforces exclusion and integrity constraints. Read the [booking engine](BOOKING_ENGINE.md) and [database guide](database.md) for invariants.

Fastify exposes a protected SSE endpoint that emits revision identifiers. The Next streaming route forwards it, and owner browser tabs refresh their selected calendar snapshot. Independently, appointment events enqueue notification jobs in PostgreSQL. The API process claims and delivers them to the local Mailpit Send API. See [live calendar](live-calendar.md) and [notifications](notifications.md).

The main user surfaces are public services and booking pages, the employee diary, and owner pages for services, employees, schedules, exceptions, customers, and appointments. See [security](SECURITY.md) for their trust boundaries and [API](API.md) for operations.
