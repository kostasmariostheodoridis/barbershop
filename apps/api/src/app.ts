import Fastify from 'fastify';
import { catalogSchema, type Catalog } from '@barbershop/contracts';
export function buildApp(readCatalog?: () => Promise<Catalog>) {
  const app = Fastify({ logger: true });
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
