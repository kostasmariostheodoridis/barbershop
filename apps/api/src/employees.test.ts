import { expect, test, vi } from 'vitest';
import type { AuthRepository, EmployeeRepository } from '@barbershop/database';
import { buildApp } from './app.js';
const id = '00000000-0000-4000-8000-000000000001';
const serviceId = '00000000-0000-4000-8000-000000000002';
const input = { name: 'Δοκιμαστικός εργαζόμενος', active: true, serviceIds: [serviceId] };
const headers = { origin: 'http://127.0.0.1:3000', cookie: `barbershop_session=${'a'.repeat(64)}` };
function fixture(role: 'owner' | 'employee' | null = 'owner') {
  const repository: AuthRepository = {
    async findUser() { return null; }, async createSession() {}, async revokeSession() {},
    async getSession() { return role ? { id, username: 'test', role } : null; },
  };
  const employees: EmployeeRepository = {
    list: vi.fn(async () => [{ ...input, id, version: 1 }]),
    create: vi.fn(async data => ({ ...data, id, version: 1 })),
    update: vi.fn(async (_id, data) => data.version === 1 ? { ...data, id, version: 2 } : null),
  };
  const app = buildApp(undefined, { repository, employees, webOrigin: headers.origin, secureCookies: false });
  return { app, employees };
}
test('owner can create employee, set qualifications and deactivate; stale edits fail', async () => {
  const { app } = fixture();
  try {
    expect((await app.inject({ url: '/api/admin/employees', headers })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/admin/employees', headers, payload: input })).statusCode).toBe(201);
    const changed = await app.inject({ method: 'PATCH', url: `/api/admin/employees/${id}`, headers, payload: { ...input, active: false, serviceIds: [], version: 1 } });
    expect(changed.json().employee.active).toBe(false);
    expect(changed.json().employee.serviceIds).toEqual([]);
    expect((await app.inject({ method: 'PATCH', url: `/api/admin/employees/${id}`, headers, payload: { ...input, version: 2 } })).statusCode).toBe(409);
  } finally { await app.close(); }
});
test('anonymous and employee accounts cannot manage employees', async () => {
  for (const role of [null, 'employee'] as const) {
    const { app, employees } = fixture(role);
    try {
      for (const method of ['GET', 'POST', 'PATCH'] as const) {
        expect((await app.inject({ method, url: `/api/admin/employees${method === 'PATCH' ? `/${id}` : ''}`, headers, ...(method === 'GET' ? {} : { payload: input }) })).statusCode).toBe(role ? 403 : 401);
      }
      expect(employees.list).not.toHaveBeenCalled(); expect(employees.create).not.toHaveBeenCalled(); expect(employees.update).not.toHaveBeenCalled();
    } finally { await app.close(); }
  }
});
test('invalid qualifications, unknown fields and foreign origins are rejected', async () => {
  const { app, employees } = fixture();
  try {
    for (const payload of [{ ...input, name: ' ' }, { ...input, serviceIds: ['invalid'] }, { ...input, serviceIds: [serviceId, serviceId] }, { ...input, role: 'owner' }]) {
      expect((await app.inject({ method: 'POST', url: '/api/admin/employees', headers, payload })).statusCode).toBe(400);
    }
    expect((await app.inject({ method: 'POST', url: '/api/admin/employees', headers: { ...headers, origin: 'https://untrusted.example' }, payload: input })).statusCode).toBe(403);
    expect(employees.create).not.toHaveBeenCalled();
    vi.mocked(employees.create).mockRejectedValueOnce({ code: '23503' });
    expect((await app.inject({ method: 'POST', url: '/api/admin/employees', headers, payload: input })).statusCode).toBe(400);
  } finally { await app.close(); }
});
