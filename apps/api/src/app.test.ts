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

test('catalog failures return a safe unavailable response', async () => {
  const app = buildApp(async () => { throw new Error('private database details'); });
  try {
    const response = await app.inject('/api/public/catalog');
    expect(response.statusCode).toBe(503);
    expect(response.body).not.toContain('private');
  } finally { await app.close(); }
});
test('public catalog strips internal fields', async () => {
  const app = buildApp(async () => ({ business: { name: 'Κουρείο', timezone: 'Europe/Athens', currency: 'EUR', isDemo: true, secret: 'hidden' }, services: [], employees: [] }));
  try {
    const response = await app.inject('/api/public/catalog');
    expect(response.statusCode).toBe(200);
    expect(response.json().business).not.toHaveProperty('secret');
    expect(response.headers['cache-control']).toBe('no-store');
    expect((await app.inject({ method: 'POST', url: '/api/public/catalog', payload: {} })).statusCode).toBe(404);
  } finally { await app.close(); }
});
