import { expect, test, vi } from 'vitest';
import { scheduleInputSchema } from '@barbershop/contracts';
import type { AuthRepository, ScheduleRepository } from '@barbershop/database';
import { buildApp } from './app.js';
const headers = { origin: 'http://127.0.0.1:3000', cookie: `barbershop_session=${'a'.repeat(64)}` };
const work = { weekday: 1, kind: 'work' as const, startMinute: 540, endMinute: 1080 };
const pause = { weekday: 1, kind: 'break' as const, startMinute: 780, endMinute: 810 };
function fixture(role: 'owner' | 'employee' | null = 'owner') {
  const repository: AuthRepository = {
    async findUser() { return null; }, async createSession() {}, async revokeSession() {},
    async getSession() { return role ? { id: '00000000-0000-4000-8000-000000000001', username: 'test', role } : null; },
  };
  const schedules: ScheduleRepository = {
    list: vi.fn(async () => ({ timezone: 'Europe/Athens', schedules: [{ target: 'business', name: 'Κουρείο', active: true, configured: false, version: 1, periods: [] }] })),
    update: vi.fn(async (_target, input) => input.version === 1 ? { version: 2 } : null),
  };
  return { app: buildApp(undefined, { repository, schedules, webOrigin: headers.origin, secureCookies: false }), schedules };
}
test('weekly rules allow split shifts, adjacent shifts, contained breaks and closed days', () => {
  for (const periods of [[], [work, pause], [{ ...work, endMinute: 720 }, { ...work, startMinute: 720 }], [{ ...work, endMinute: 720 }, { ...work, startMinute: 840 }], [{ ...work, startMinute: 1380, endMinute: 1440 }]]) {
    expect(scheduleInputSchema.safeParse({ version: 1, periods }).success).toBe(true);
  }
});
test('weekly rules reject overlaps, breaks outside shifts, midnight wrap and invalid days', () => {
  for (const periods of [[work, { ...work, startMinute: 600 }], [work, pause, { ...pause, startMinute: 790 }], [work, { ...pause, endMinute: 1100 }], [pause], [{ ...work, startMinute: 1000, endMinute: 600 }], [{ ...work, weekday: 8 }], [{ ...work, startMinute: 540.5 }]]) {
    expect(scheduleInputSchema.safeParse({ version: 1, periods }).success).toBe(false);
  }
});
test('owner can read and save schedules; stale versions and invalid input are rejected', async () => {
  const { app, schedules } = fixture();
  try {
    expect((await app.inject({ url: '/api/admin/schedules', headers })).json().timezone).toBe('Europe/Athens');
    expect((await app.inject({ method: 'PUT', url: '/api/admin/schedules/business', headers, payload: { version: 1, periods: [work, pause] } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'PUT', url: '/api/admin/schedules/business', headers, payload: { version: 2, periods: [] } })).statusCode).toBe(409);
    expect((await app.inject({ method: 'PUT', url: '/api/admin/schedules/business', headers, payload: { version: 1, periods: [pause] } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PUT', url: '/api/admin/schedules/business', headers: { ...headers, origin: 'https://untrusted.example' }, payload: { version: 1, periods: [] } })).statusCode).toBe(403);
    vi.mocked(schedules.update).mockRejectedValueOnce({ code: '23P01' });
    expect((await app.inject({ method: 'PUT', url: '/api/admin/schedules/business', headers, payload: { version: 1, periods: [] } })).statusCode).toBe(400);
  } finally { await app.close(); }
});
test('schedule read and write require an owner session', async () => {
  for (const role of [null, 'employee'] as const) {
    const { app, schedules } = fixture(role);
    try {
      expect((await app.inject({ url: '/api/admin/schedules', headers })).statusCode).toBe(role ? 403 : 401);
      expect((await app.inject({ method: 'PUT', url: '/api/admin/schedules/business', headers, payload: { version: 1, periods: [] } })).statusCode).toBe(role ? 403 : 401);
      expect(schedules.list).not.toHaveBeenCalled(); expect(schedules.update).not.toHaveBeenCalled();
    } finally { await app.close(); }
  }
});
