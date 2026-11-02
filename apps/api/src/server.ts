import { fileURLToPath } from 'node:url';
import { createDatabase, createCatalogRepository } from '@barbershop/database';
import { buildApp } from './app.js';
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
if (!process.env.DATABASE_URL) throw new Error('Missing local database configuration.');
const database = createDatabase(process.env.DATABASE_URL);
const app = buildApp(createCatalogRepository(database));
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
