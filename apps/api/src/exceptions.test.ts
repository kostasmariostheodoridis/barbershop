import { expect, test, vi } from 'vitest';
import { exceptionInputSchema, type CalendarException } from '@barbershop/contracts';
import type { AuthRepository, ExceptionRepository } from '@barbershop/database';
import { buildApp } from './app.js';
const id = '00000000-0000-4000-8000-000000000001';
const headers = { origin: 'http://127.0.0.1:3000', cookie: `barbershop_session=${'a'.repeat(64)}` };
const input = { target: 'business', kind: 'holiday' as const, startDate: '2026-12-25', endDate: '2026-12-25', allDay: true, startMinute: null, endMinute: null, reason: 'Fictional test', active: true };
function fixture(role: 'owner' | 'employee' | null = 'owner') {
  const repository: AuthRepository = {
    async findUser() { return null; }, async createSession() {}, async revokeSession() {},
    async getSession() { return role ? { id, username: 'test', role } : null; },
  };
  const exceptions: ExceptionRepository = {
    list: vi.fn(async () => [{ ...input, id, version: 1, targetName: 'Κουρείο' } as CalendarException]),
    create: vi.fn(async () => ({ id, version: 1 })),
    update: vi.fn(async (_id, data) => data.version === 1 ? { id, version: 2 } : null),
  };
  return { app: buildApp(undefined, { repository, exceptions, webOrigin: headers.origin, secureCookies: false }), exceptions };
}
test('dated exceptions support holidays, inclusive leave ranges and part-day closures', () => {
  expect(exceptionInputSchema.safeParse(input).success).toBe(true);
  expect(exceptionInputSchema.safeParse({ ...input, target: id, kind: 'leave', endDate: '2026-12-30' }).success).toBe(true);
  expect(exceptionInputSchema.safeParse({ ...input, kind: 'closure', allDay: false, startMinute: 900, endMinute: 1440 }).success).toBe(true);
  expect(exceptionInputSchema.safeParse({ ...input, startDate: '2028-02-29', endDate: '2028-02-29' }).success).toBe(true);
});
test('exceptions reject impossible dates, reversed ranges, incompatible targets and invalid times', () => {
  for (const invalid of [{ ...input, startDate: '2026-02-30' }, { ...input, startDate: '2026-12-26' }, { ...input, kind: 'leave' }, { ...input, target: id }, { ...input, startMinute: 500 }, { ...input, allDay: false, startMinute: 900, endMinute: 800 }, { ...input, allDay: false, startMinute: 900, endMinute: 1000, endDate: '2026-12-26' }, { ...input, startDate: '0000-01-01' }]) expect(exceptionInputSchema.safeParse(invalid).success).toBe(false);
});
test('owner can manage exceptions; stale and invalid updates fail', async () => {
  const { app, exceptions } = fixture();
  try {
    expect((await app.inject({ url: '/api/admin/exceptions', headers })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/admin/exceptions', headers, payload: input })).statusCode).toBe(201);
    expect((await app.inject({ method: 'PATCH', url: `/api/admin/exceptions/${id}`, headers, payload: { ...input, active: false, version: 1 } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'PATCH', url: `/api/admin/exceptions/${id}`, headers, payload: { ...input, version: 2 } })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: '/api/admin/exceptions', headers, payload: { ...input, kind: 'leave' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/admin/exceptions', headers: { ...headers, origin: 'https://untrusted.example' }, payload: input })).statusCode).toBe(403);
    vi.mocked(exceptions.create).mockRejectedValueOnce({ code: '23503' });
    expect((await app.inject({ method: 'POST', url: '/api/admin/exceptions', headers, payload: { ...input, target: id, kind: 'leave' } })).statusCode).toBe(400);
  } finally { await app.close(); }
});
test('exceptions and notes are accessible only by the owner', async () => {
  for (const role of [null, 'employee'] as const) {
    const { app, exceptions } = fixture(role);
    try {
      for (const method of ['GET', 'POST', 'PATCH'] as const) {
        expect((await app.inject({ method, url: `/api/admin/exceptions${method === 'PATCH' ? `/${id}` : ''}`, headers, ...(method === 'GET' ? {} : { payload: input }) })).statusCode).toBe(role ? 403 : 401);
      }
      expect(exceptions.list).not.toHaveBeenCalled(); expect(exceptions.create).not.toHaveBeenCalled(); expect(exceptions.update).not.toHaveBeenCalled();
    } finally { await app.close(); }
  }
});
