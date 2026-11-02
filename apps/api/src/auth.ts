import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { serviceInputSchema, serviceUpdateSchema, serviceIdSchema, loginSchema } from '@barbershop/contracts';
import { hashPassword, verifyPassword, type AuthRepository, type ServiceRepository } from '@barbershop/database';
export const sessionCookie = 'barbershop_session';
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const dummyHash = hashPassword(randomBytes(24).toString('hex'));
export async function registerAuth(app: FastifyInstance, repository: AuthRepository, options: { webOrigin: string; secureCookies: boolean; services?: ServiceRepository }) {
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  const cookieOptions = { path: '/', httpOnly: true, sameSite: 'strict' as const, secure: options.secureCookies };
  async function currentUser(request: FastifyRequest) {
    const token = request.cookies[sessionCookie];
    return token && /^[a-f0-9]{64}$/.test(token) ? repository.getSession(tokenHash(token)) : null;
  }
  const sameOrigin = async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.headers.origin !== options.webOrigin) return reply.code(403).send({ message: 'Η ενέργεια δεν επιτρέπεται.' });
  };
  async function owner(request: FastifyRequest, reply: FastifyReply) {
    reply.header('Cache-Control', 'no-store');
    const user = await currentUser(request);
    if (!user) { reply.code(401).send({ message: 'Απαιτείται σύνδεση.' }); return null; }
    if (user.role !== 'owner') { reply.code(403).send({ message: 'Απαιτούνται δικαιώματα ιδιοκτήτη.' }); return null; }
    return user;
  }
  if (options.services) {
    const services = options.services;
    app.get('/api/admin/services', async (request, reply) => {
      if (!await owner(request, reply)) return;
      return { services: await services.list() };
    });
    app.post('/api/admin/services', { bodyLimit: 4096, onRequest: sameOrigin }, async (request, reply) => {
      const user = await owner(request, reply); if (!user) return;
      const input = serviceInputSchema.safeParse(request.body);
      if (!input.success) return reply.code(400).send({ message: 'Έλεγξε το όνομα, τη διάρκεια και την τιμή.' });
      return reply.code(201).send({ service: await services.create(input.data, user.id) });
    });
    app.patch('/api/admin/services/:id', { bodyLimit: 4096, onRequest: sameOrigin }, async (request, reply) => {
      const user = await owner(request, reply); if (!user) return;
      const id = serviceIdSchema.safeParse((request.params as { id: string }).id);
      const input = serviceUpdateSchema.safeParse(request.body);
      if (!id.success || !input.success) return reply.code(400).send({ message: 'Μη έγκυρα στοιχεία υπηρεσίας.' });
      const service = await services.update(id.data, input.data, user.id);
      if (!service) return reply.code(409).send({ message: 'Η υπηρεσία άλλαξε ή δεν υπάρχει πλέον. Ανανέωσε τον κατάλογο πριν συνεχίσεις.' });
      return { service };
    });
  }
  app.post('/api/auth/login', { bodyLimit: 4096, onRequest: sameOrigin, config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const input = loginSchema.safeParse(request.body);
    if (!input.success) return reply.code(400).send({ message: 'Έλεγξε το όνομα χρήστη και τον κωδικό.' });
    const user = await repository.findUser(input.data.username);
    const valid = await verifyPassword(input.data.password, user?.passwordHash ?? await dummyHash);
    if (!user || !valid) return reply.code(401).send({ message: 'Λανθασμένο όνομα χρήστη ή κωδικός.' });
    const token = randomBytes(32).toString('hex');
    const durationSeconds = 8 * 60 * 60;
    await repository.createSession(tokenHash(token), user.id, new Date(Date.now() + durationSeconds * 1000));
    const previous = request.cookies[sessionCookie];
    if (previous && /^[a-f0-9]{64}$/.test(previous)) await repository.revokeSession(tokenHash(previous));
    reply.setCookie(sessionCookie, token, { ...cookieOptions, maxAge: durationSeconds });
    return { user: { id: user.id, username: user.username, role: user.role } };
  });
  app.get('/api/auth/me', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const user = await currentUser(request);
    if (!user) return reply.code(401).send({ message: 'Απαιτείται σύνδεση.' });
    return { user };
  });
  app.post('/api/auth/logout', { onRequest: sameOrigin }, async (request, reply) => {
    const token = request.cookies[sessionCookie];
    if (token && /^[a-f0-9]{64}$/.test(token)) await repository.revokeSession(tokenHash(token));
    reply.clearCookie(sessionCookie, cookieOptions).header('Cache-Control', 'no-store');
    return { ok: true };
  });
  app.get('/api/admin/access', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const user = await currentUser(request);
    if (!user) return reply.code(401).send({ message: 'Απαιτείται σύνδεση.' });
    if (user.role !== 'owner') return reply.code(403).send({ message: 'Απαιτούνται δικαιώματα ιδιοκτήτη.' });
    return { user };
  });
}
