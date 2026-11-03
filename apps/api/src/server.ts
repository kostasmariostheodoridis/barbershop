import { fileURLToPath } from 'node:url';
import { createAppointmentRepository, createAvailabilityRepository, createExceptionRepository, createScheduleRepository, createEmployeeRepository, createServiceRepository, createAuthRepository, createDatabase, createCatalogRepository } from '@barbershop/database';
import { buildApp } from './app.js';
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
if (!process.env.DATABASE_URL) throw new Error('Missing local database configuration.');
const database = createDatabase(process.env.DATABASE_URL);
const appointments = createAppointmentRepository(database, process.env.SESSION_SECRET ?? '');
const app = buildApp(createCatalogRepository(database), { repository: createAuthRepository(database), appointments, services: createServiceRepository(database), employees: createEmployeeRepository(database), schedules: createScheduleRepository(database), exceptions: createExceptionRepository(database), webOrigin: process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000', secureCookies: process.env.NODE_ENV === 'production' }, createAvailabilityRepository(database), { repository: appointments, webOrigin: process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000' });
app.addHook('onClose', async () => { await database.pool.end(); });
try {
  const identity = await database.pool.query('SELECT installation_id FROM installation WHERE singleton');
  if (!process.env.INSTALLATION_ID || identity.rows[0]?.installation_id !== process.env.INSTALLATION_ID) throw new Error('Installation mismatch');
  await app.listen({ port: 3001, host: '127.0.0.1' });
}
catch { console.error('API startup failed. Check local services and configuration.'); await app.close(); process.exit(1); }
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => { await app.close(); process.exit(0); });
}
