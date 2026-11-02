import { expect, test, vi } from 'vitest';
import type { AuthRepository, ServiceRepository } from '@barbershop/database';
import { buildApp } from './app.js';
const origin = 'http://127.0.0.1:3000';
const id = '00000000-0000-4000-8000-000000000001';
const service = { id, name: 'Δοκιμαστική υπηρεσία', durationMinutes: 30, priceCents: 1500, active: true, version: 1 };
const headers = { origin, cookie: `barbershop_session=${'a'.repeat(64)}` };
function fixture(role: 'owner' | 'employee' | null = 'owner') {
  const auth: AuthRepository = {
    async findUser() { return null; }, async createSession() {}, async revokeSession() {},
    async getSession() { return role ? { id, username: 'test', role } : null; },
  };
  const services: ServiceRepository = {
    list: vi.fn(async () => [service]),
    create: vi.fn(async input => ({ ...service, ...input })),
    update: vi.fn(async (_id, input) => input.version === 1 ? { ...service, ...input, version: 2 } : null),
  };
  return { app: buildApp(undefined, { repository: auth, services, webOrigin: origin, secureCookies: false }), services };
}
test('owner can list, create and edit services; stale edits fail', async () => {
  const { app } = fixture();
  try {
    expect((await app.inject({ url: '/api/admin/services', headers })).statusCode).toBe(200);
    const { id: _, version: __, ...input } = service;
    expect((await app.inject({ method: 'POST', url: '/api/admin/services', headers, payload: input })).statusCode).toBe(201);
    expect((await app.inject({ method: 'PATCH', url: `/api/admin/services/${id}`, headers, payload: { ...input, active: false, version: 1 } })).json().service.active).toBe(false);
    expect((await app.inject({ method: 'PATCH', url: `/api/admin/services/${id}`, headers, payload: { ...input, version: 2 } })).statusCode).toBe(409);
  } finally { await app.close(); }
});
test('anonymous and employee requests cannot read or modify services', async () => {
  for (const role of [null, 'employee'] as const) {
    const { app, services } = fixture(role);
    try {
      for (const method of ['GET', 'POST', 'PATCH'] as const) {
        const response = await app.inject({ method, url: `/api/admin/services${method === 'PATCH' ? `/${id}` : ''}`, headers, ...(method === 'GET' ? {} : { payload: {} }) });
        expect(response.statusCode).toBe(role ? 403 : 401);
      }
      expect(services.list).not.toHaveBeenCalled();expect(services.create).not.toHaveBeenCalled();expect(services.update).not.toHaveBeenCalled();
    } finally { await app.close(); }
  }
});
test('invalid values and cross-origin writes never reach storage', async () => {
  const { app, services } = fixture();
  try {
    const { id: _, version: __, ...input } = service;
    for (const payload of [{ ...input, name: ' ' }, { ...input, durationMinutes: 0 }, { ...input, durationMinutes: 1.5 }, { ...input, priceCents: -1 }, { ...input, priceCents: 1.5 }, { ...input, admin: true }]) {
      expect((await app.inject({ method: 'POST', url: '/api/admin/services', headers, payload })).statusCode).toBe(400);
    }
    expect((await app.inject({ method: 'POST', url: '/api/admin/services', headers: { ...headers, origin: 'https://untrusted.example' }, payload: input })).statusCode).toBe(403);
    expect(services.create).not.toHaveBeenCalled();
  } finally { await app.close(); }
});
