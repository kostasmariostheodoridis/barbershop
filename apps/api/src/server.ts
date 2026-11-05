import { fileURLToPath } from 'node:url';
import { createCustomerRepository, createEmployeeAccess, createLiveRepository, createNotificationRepository, createAppointmentRepository, createAvailabilityRepository, createExceptionRepository, createScheduleRepository, createEmployeeRepository, createServiceRepository, createAuthRepository, createDatabase, createCatalogRepository } from '@barbershop/database';
import {createMailpitTransport,createNotificationWorker} from './notifications.js';
import { buildApp } from './app.js';
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
if (!process.env.DATABASE_URL) throw new Error('Missing local database configuration.');
const database = createDatabase(process.env.DATABASE_URL);
const appointments = createAppointmentRepository(database, process.env.SESSION_SECRET ?? '');
const app = buildApp(createCatalogRepository(database), { repository: createAuthRepository(database), live:createLiveRepository(database), employeeAccess:createEmployeeAccess(database), customers:createCustomerRepository(database), appointments, services: createServiceRepository(database), employees: createEmployeeRepository(database), schedules: createScheduleRepository(database), exceptions: createExceptionRepository(database), webOrigin: process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000', secureCookies: process.env.NODE_ENV === 'production' }, createAvailabilityRepository(database), { repository: appointments, webOrigin: process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000' });
const worker=createNotificationWorker(createNotificationRepository(database),createMailpitTransport(`http://127.0.0.1:${process.env.MAILPIT_HTTP_PORT??'58025'}`),process.env.SESSION_SECRET??'',process.env.WEB_ORIGIN??'http://127.0.0.1:3000',()=>app.log.warn('Notification delivery/worker failed; jobs retained for retry or inspection.'));
app.addHook('onClose', async () => { await worker.stop(); await database.pool.end(); });
try {
  const identity = await database.pool.query('SELECT installation_id FROM installation WHERE singleton');
  if (!process.env.INSTALLATION_ID || identity.rows[0]?.installation_id !== process.env.INSTALLATION_ID) throw new Error('Installation mismatch');
  await app.listen({ port: Number(process.env.API_PORT??3001), host: '127.0.0.1' });
  worker.start();
}
catch { console.error('API startup failed. Check local services and configuration.'); await app.close(); process.exit(1); }
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => { await app.close(); process.exit(0); });
}
