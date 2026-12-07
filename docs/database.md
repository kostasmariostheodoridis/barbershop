# Database

PostgreSQL 18 is the reference database. Drizzle loads scheduling read models and migrations define the persistence constraints. The `pg` pool and parameterized SQL handle transactions, locks and selected repository writes.

| Data group | Tables and responsibilities |
| --- | --- |
| Installation | `installation`, `business_settings`, and `schema_migrations` hold identity, local policy, and applied filename/checksum records. |
| Catalog and availability | `services`, `employees`, `employee_services`, `weekly_schedules`, `weekly_schedule_periods`, and `calendar_exceptions` hold qualifications, hours, and closures. |
| Access and audit | `staff_users`, `staff_sessions`, `auth_audit`, `admin_audit`, `employee_account_audit`, and `customer_edit_audit` track credentials, sessions and protected changes. |
| Bookings | `customers`, `appointments`, `appointment_services`, `appointment_events`, and `appointment_mutations` hold appointments, original prices and durations, event history and idempotent movements. |
| Delivery and live updates | `notification_jobs` holds event and reminder jobs. `appointment_live_state` holds the monotonic calendar revision. |

Migrations live in `packages/database/migrations`. The current series contains 16 SQL files. The migration runner uses a transaction and advisory lock, validates the installation and rejects checksum drift for applied files. It refuses to initialize an unrecognized nonempty database. Prefer a new migration for a schema change.

Appointment occupancy uses half-open `tstzrange` intervals. A GiST exclusion constraint with `btree_gist` rejects overlapping occupancy for a single employee, even if a caller bypasses the repository. Schedule periods have overlap exclusion and deferred break-containment checks. Foreign keys, checks and versions enforce additional invariants. Operational transaction behavior is described in the [booking engine](BOOKING_ENGINE.md).

Use `npm run demo:init` for a fresh demo. Manual migrations and test data setup are documented in [local setup](local-setup.md). The [integration suite](TESTING.md) exercises SQL constraints, rollback, concurrent booking, staff/customer isolation, and database-backed delivery.
