import { expect, test } from 'vitest';
import { buildApp } from './app.js';
test('health endpoint responds without exposing configuration', async () => {
  const app = buildApp();
  try {
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', service: 'barbershop-api' });
    expect((await app.inject({ method: 'GET', url: '/customers' })).statusCode).toBe(404);
  } finally { await app.close(); }
});
