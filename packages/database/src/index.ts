import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { catalogSchema, type Catalog } from '@barbershop/contracts';
export function createDatabase(connectionString: string) {
  const pool = new pg.Pool({ connectionString, max: 5, connectionTimeoutMillis: 3000, statement_timeout: 5000 });
  const db = drizzle(pool);
  return { pool, db };
}
export type Database = ReturnType<typeof createDatabase>;
export function createCatalogRepository(database: Database) {
  return async (): Promise<Catalog> => {
    // One transaction snapshot keeps related records consistent during future admin edits.
    return database.db.transaction(async tx => {
      const business = await tx.execute(sql`SELECT name, timezone, currency, is_demo AS "isDemo" FROM business_settings WHERE singleton = true`);
      const services = await tx.execute(sql`SELECT id, name, duration_minutes AS "durationMinutes", price_cents AS "priceCents" FROM services WHERE active ORDER BY display_order, id`);
      const employees = await tx.execute(sql`SELECT e.id, e.name, COALESCE(array_agg(es.service_id ORDER BY es.service_id) FILTER (WHERE s.active), ARRAY[]::uuid[]) AS "serviceIds" FROM employees e LEFT JOIN employee_services es ON es.employee_id = e.id LEFT JOIN services s ON s.id = es.service_id WHERE e.active GROUP BY e.id ORDER BY e.display_order, e.id`);
      return catalogSchema.parse({ business: business.rows[0], services: services.rows, employees: employees.rows });
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
  };
}

export { hashPassword, verifyPassword } from './password.js';
export { createAuthRepository, type AuthRepository } from './auth.js';

export { createServiceRepository, type ServiceRepository } from './services.js';

export { createEmployeeRepository, type EmployeeRepository } from './employees.js';

export { createScheduleRepository, type ScheduleRepository } from './schedules.js';

export { createExceptionRepository, type ExceptionRepository } from './exceptions.js';

export { createAvailabilityRepository, type AvailabilityRepository } from './availability.js';

export { createAppointmentRepository, BookingFailure, type AppointmentRepository } from './appointments.js';

export {createNotificationRepository,notificationPayloadSchema,type NotificationPayload,type NotificationJob,type NotificationRepository} from './notifications.js';

export {createLiveRepository,type LiveRepository} from './live.js';
export {createEmployeeAccess,type EmployeeAccess} from './employee-access.js';
export {createCustomerRepository,type CustomerRepository} from './customers.js';
