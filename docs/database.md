# Database foundation

PostgreSQL is authoritative. Drizzle ORM with node-postgres performs runtime reads. SQL migrations are the canonical database schema and are reviewed in Git. No production database is configured.

## Current tables
- installation: one local installation identity and environment, used to reject connections to another installation. The API checks its identity on startup.
- business_settings: one business name, IANA timezone, EUR currency and fictional-demo flag. Contact details and branding settings follow later.
- services: UUID, name, duration in minutes, integer price in euro cents, active status and display order.
- employees: UUID, fictional display name, active status and order. Employee records are not login accounts.
- employee_services: many-to-many qualifications with composite primary key and foreign keys.
- schema_migrations: applied migration filename, SHA-256 checksum and timestamp.

## Safe local commands
`npm run db:migrate` applies unapplied SQL in a transaction under an advisory lock. Changed applied migrations are rejected. An unrecognized nonempty database is refused; an installation identity mismatch rolls back. This command deliberately requires the local barbershop database and configured loopback port.

`npm run db:seed` adds fictional data only to an empty catalog in the recognized demo installation. Re-running preserves existing records. It does not reset or overwrite a catalog. Never use this seed in production.

`npm run db:verify` validates the readable catalog, invalid duration/price constraints and foreign keys. Test inserts are rolled back. No existing records are deleted.

## Public read model
GET /api/public/catalog returns only business display fields, active services, active employee names and their active service IDs. No customer, login or secret data is exposed. All fields are validated with shared Zod contracts. Reads use a consistent repeatable-read snapshot. No public write endpoint exists.

Prices are integers (1500 means EUR 15.00). The website formats prices using el-GR and requests fresh data. API failures show a Greek unavailable message; there is no misleading hardcoded fallback catalog.

## Not yet implemented
Working schedules, customer records, appointments, availability, authentication, audit records, notification jobs and administrator edits. Complete client initialization and database isolation tests will be expanded when those workflows are built.
