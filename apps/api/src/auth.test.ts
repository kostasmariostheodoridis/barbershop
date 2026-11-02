import { expect, test } from 'vitest';
import { hashPassword, verifyPassword, type AuthRepository } from '@barbershop/database';
import type { SessionUser } from '@barbershop/contracts';
import { buildApp } from './app.js';
const origin = 'http://127.0.0.1:3000';
const password = 'Only-a-fictional-test-password-123';
const passwordHash = hashPassword(password);
async function fixture(role: 'owner' | 'employee' = 'owner') {
  const user = { id: '00000000-0000-4000-8000-000000000001', username: 'owner', role };
  const sessions = new Map<string, { user: SessionUser; expiresAt: Date }>();
  const repository: AuthRepository = {
    async findUser(username) { return username === 'owner' ? { ...user, passwordHash: await passwordHash } : null; },
    async createSession(hash, _id, expiresAt) { sessions.set(hash, { user, expiresAt }); },
    async getSession(hash) { const entry = sessions.get(hash); return entry && entry.expiresAt > new Date() ? entry.user : null; },
    async revokeSession(hash) { sessions.delete(hash); },
  };
  const app = buildApp(undefined, { repository, webOrigin: origin, secureCookies: false });
  return { app, sessions };
}
test('passwords use salted scrypt and reject incorrect passwords', async () => {
  const hash = await passwordHash;
  expect(hash).not.toContain(password);
  expect(await hashPassword(password)).not.toBe(hash);
  expect(await verifyPassword(password, hash)).toBe(true);
  expect(await verifyPassword('wrong', hash)).toBe(false);
  expect(await verifyPassword(password, 'malformed')).toBe(false);
});
test('login creates private cookie, rotates tokens and logout revokes access', async () => {
  const { app, sessions } = await fixture();
  try {
    expect((await app.inject('/api/admin/access')).statusCode).toBe(401);
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { origin }, payload: { username: 'owner', password } });
    expect(login.statusCode).toBe(200);
    expect(login.body).not.toContain('passwordHash');
    const cookie = String(login.headers['set-cookie']);
    expect(cookie).toContain('HttpOnly'); expect(cookie).toContain('SameSite=Strict');
    const pair = cookie.split(';')[0];
    expect((await app.inject({ url: '/api/admin/access', headers: { cookie: pair } })).statusCode).toBe(200);
    expect(sessions.has(pair.split('=')[1])).toBe(false);
    const second = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { origin, cookie: pair }, payload: { username: 'owner', password } });
    const nextPair = String(second.headers['set-cookie']).split(';')[0];
    expect(nextPair).not.toBe(pair);
    expect((await app.inject({ url: '/api/auth/me', headers: { cookie: pair } })).statusCode).toBe(401);
    const logout = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { origin, cookie: nextPair }, payload: {} });
    expect(logout.statusCode).toBe(200);
    expect((await app.inject({ url: '/api/auth/me', headers: { cookie: nextPair } })).statusCode).toBe(401);
  } finally { await app.close(); }
});
test('login and logout reject cross-origin or missing-origin requests', async () => {
  const { app } = await fixture();
  try {
    for (const url of ['/api/auth/login', '/api/auth/logout']) {
      for (const headers of [{}, { origin: 'https://untrusted.example' }]) {
        expect((await app.inject({ method: 'POST', url, headers, payload: {} })).statusCode).toBe(403);
      }
    }
  } finally { await app.close(); }
});
test('wrong password and unknown user have the same response, repeated attempts are throttled', async () => {
  const { app } = await fixture();
  try {
    let first;
    for (let index = 0; index < 6; index++) {
      const response = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { origin }, payload: { username: index % 2 ? 'unknown' : 'owner', password: 'wrong' } });
      expect(response.statusCode).toBe(index === 5 ? 429 : 401);
      if (index === 0) first = response.body;
      if (index < 5) expect(response.body).toBe(first);
    }
  } finally { await app.close(); }
});
test('employee session cannot access owner page; expired and forged sessions are rejected', async () => {
  const { app, sessions } = await fixture('employee');
  try {
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { origin }, payload: { username: 'owner', password } });
    const cookie = String(login.headers['set-cookie']).split(';')[0];
    expect((await app.inject({ url: '/api/admin/access', headers: { cookie } })).statusCode).toBe(403);
    for (const session of sessions.values()) session.expiresAt = new Date(0);
    expect((await app.inject({ url: '/api/auth/me', headers: { cookie } })).statusCode).toBe(401);
    expect((await app.inject({ url: '/api/auth/me', headers: { cookie: `barbershop_session=${'a'.repeat(64)}` } })).statusCode).toBe(401);
  } finally { await app.close(); }
});
