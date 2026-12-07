import Fastify from 'fastify';
import { registerAuth } from './auth.js';
import { registerAvailability } from './availability.js';
import { registerBookings } from './bookings.js';
import type { CustomerRepository, EmployeeAccess, LiveRepository, AuthRepository, ServiceRepository, EmployeeRepository, ScheduleRepository, ExceptionRepository, AvailabilityRepository, AppointmentRepository } from '@barbershop/database';
import { catalogSchema, type Catalog } from '@barbershop/contracts';
export function buildApp(readCatalog?: () => Promise<Catalog>, auth?: { repository: AuthRepository; webOrigin: string; secureCookies: boolean; services?: ServiceRepository; employees?: EmployeeRepository; schedules?: ScheduleRepository; exceptions?: ExceptionRepository; appointments?: AppointmentRepository; live?: LiveRepository; employeeAccess?: EmployeeAccess; customers?: CustomerRepository }, availability?: AvailabilityRepository, bookings?: { repository: AppointmentRepository; webOrigin: string }) {
  const app = Fastify({
    logger: {
      serializers: {
        req: request => ({ method: request.method, route: request.routeOptions?.url }),
      },
      redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
    },
  });
  app.setErrorHandler((error, _request, reply) => {
    const code = error && typeof error === 'object' && 'statusCode' in error ? error.statusCode : undefined;
    const status = typeof code === 'number' && code >= 400 && code < 500 ? code : 503;
    reply.code(status).send({ message: status === 429 ? 'Πολλές προσπάθειες. Δοκίμασε ξανά αργότερα.' : 'Η ενέργεια δεν είναι προσωρινά διαθέσιμη.' });
  });
  if (bookings) app.register(async scope => registerBookings(scope, bookings.repository, bookings.webOrigin));
  if (availability) app.register(async scope => registerAvailability(scope, availability));
  if (auth) app.register(async scope => registerAuth(scope, auth.repository, auth));
  app.get('/health', async () => ({ status: 'ok', service: 'barbershop-api' }));
  app.get('/api/public/catalog', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    try {
      if (!readCatalog) throw new Error('Catalog not configured');
      return catalogSchema.parse(await readCatalog());
    } catch {
      return reply.code(503).send({ message: 'Ο κατάλογος δεν είναι προσωρινά διαθέσιμος.' });
    }
  });
  return app;
}
