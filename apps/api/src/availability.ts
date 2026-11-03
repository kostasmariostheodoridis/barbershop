import type { FastifyInstance } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import type { AvailabilityRepository } from '@barbershop/database';
import { availabilityQuerySchema } from '@barbershop/contracts';
export async function registerAvailability(app: FastifyInstance, repository: AvailabilityRepository) {
  await app.register(rateLimit, { global: false });
  app.get('/api/public/booking-context', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return repository.context();
  });
  app.get('/api/public/availability', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const query = availabilityQuerySchema.safeParse(request.query);
    if (!query.success) return reply.code(400).send({ message: 'Επίλεξε έγκυρη υπηρεσία, ημερομηνία και κουρέα.' });
    try { return await repository.availability(query.data); }
    catch (error) {
      if (error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 404) return reply.code(404).send({ message: 'Η υπηρεσία δεν είναι διαθέσιμη.' });
      throw error;
    }
  });
}
