import {z} from 'zod';
import {registerLive} from './live.js';
import { bookingError } from './bookings.js';
import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { customerUpdateSchema, appointmentOutcomeSchema, rescheduleQuerySchema, rescheduleInputSchema, manualBookingInputSchema, appointmentCalendarQuerySchema, availabilityQuerySchema, exceptionInputSchema, exceptionUpdateSchema, scheduleInputSchema, scheduleTargetSchema, employeeInputSchema, employeeUpdateSchema, serviceInputSchema, serviceUpdateSchema, serviceIdSchema, loginSchema } from '@barbershop/contracts';
import { hashPassword, verifyPassword, type CustomerRepository, EmployeeAccess, LiveRepository, type AuthRepository, type ServiceRepository, type EmployeeRepository, type ScheduleRepository, type ExceptionRepository, type AppointmentRepository } from '@barbershop/database';
export const sessionCookie = 'barbershop_session';
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const dummyHash = hashPassword(randomBytes(24).toString('hex'));
export async function registerAuth(app: FastifyInstance, repository: AuthRepository, options: { webOrigin: string; secureCookies: boolean; services?: ServiceRepository; employees?: EmployeeRepository; schedules?: ScheduleRepository; exceptions?: ExceptionRepository; appointments?: AppointmentRepository; live?: LiveRepository; employeeAccess?: EmployeeAccess; customers?: CustomerRepository }) {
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
  if(options.live)registerLive(app,options.live,currentUser,options.webOrigin);
  if(options.customers){const customers=options.customers;
   app.get('/api/admin/customers',async(request,reply)=>{if(!await owner(request,reply))return;const query=z.object({q:z.string().trim().max(120).default('')}).strict().safeParse(request.query);if(!query.success)return reply.code(400).send({});return {customers:await customers.search(query.data.q)};});
   app.patch('/api/admin/customers/:id',{bodyLimit:4096,onRequest:sameOrigin},async(request,reply)=>{const user=await owner(request,reply);if(!user)return;const id=serviceIdSchema.safeParse((request.params as {id:string}).id),input=customerUpdateSchema.safeParse(request.body);if(!id.success||!input.success)return reply.code(400).send({message:'Έλεγξε τα στοιχεία του πελάτη.'});try{return {customer:await customers.update(id.data,input.data,user.id)};}catch(error){return bookingError(error,reply);}});
   app.get('/api/admin/customers/:id',async(request,reply)=>{if(!await owner(request,reply))return;const id=serviceIdSchema.safeParse((request.params as {id:string}).id);if(!id.success)return reply.code(400).send({});const result=await customers.history(id.data);return result??reply.code(404).send({message:'Ο πελάτης δεν βρέθηκε.'});});
  }
  if(options.employeeAccess){
   const access=options.employeeAccess;
   app.post('/api/admin/employee-account',{bodyLimit:4096,onRequest:sameOrigin},async(request,reply)=>{
    const user=await owner(request,reply);if(!user)return;
    const input=z.object({employeeId:z.uuid(),username:z.string().regex(/^[a-zA-Z0-9_.-]{3,64}$/),password:z.string().min(12).max(256),active:z.boolean()}).strict().safeParse(request.body);
    if(!input.success)return reply.code(400).send({message:'Έλεγξε το όνομα χρήστη και τον κωδικό (τουλάχιστον 12 χαρακτήρες).'});
    try{return await access.save(user.id,input.data.employeeId,input.data.username,input.data.password,input.data.active);}catch(error){return bookingError(error,reply);}
   });
   app.get('/api/employee/appointments',async(request,reply)=>{
    reply.header('Cache-Control','no-store');const user=await currentUser(request);if(!user)return reply.code(401).send({});if(user.role!=='employee')return reply.code(403).send({});
    const query=z.object({date:z.iso.date().refine(d=>!d.startsWith('0000'))}).strict().safeParse(request.query);if(!query.success)return reply.code(400).send({});return {appointments:await access.own(user.id,query.data.date)};
   });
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
  if (options.employees) {
    const employees = options.employees;
    app.get('/api/admin/employees', async (request, reply) => {
      if (!await owner(request, reply)) return;
      return { employees: await employees.list() };
    });
    const invalidReference = (error: unknown) => error && typeof error === 'object' && 'code' in error && error.code === '23503';
    app.post('/api/admin/employees', { bodyLimit: 16384, onRequest: sameOrigin }, async (request, reply) => {
      const user = await owner(request, reply); if (!user) return;
      const input = employeeInputSchema.safeParse(request.body);
      if (!input.success) return reply.code(400).send({ message: 'Έλεγξε το όνομα και τις επιλεγμένες υπηρεσίες.' });
      try { return reply.code(201).send({ employee: await employees.create(input.data, user.id) }); }
      catch (error) {
        if (invalidReference(error)) return reply.code(400).send({ message: 'Κάποια υπηρεσία δεν υπάρχει πλέον. Ανανέωσε τον κατάλογο.' });
        throw error;
      }
    });
    app.patch('/api/admin/employees/:id', { bodyLimit: 16384, onRequest: sameOrigin }, async (request, reply) => {
      const user = await owner(request, reply); if (!user) return;
      const id = serviceIdSchema.safeParse((request.params as { id: string }).id);
      const input = employeeUpdateSchema.safeParse(request.body);
      if (!id.success || !input.success) return reply.code(400).send({ message: 'Μη έγκυρα στοιχεία εργαζομένου.' });
      try {
        const employee = await employees.update(id.data, input.data, user.id);
        if (!employee) return reply.code(409).send({ message: 'Ο εργαζόμενος άλλαξε ή δεν υπάρχει πλέον. Φόρτωσε τη νεότερη έκδοση.' });
        return { employee };
      } catch (error) {
        if (invalidReference(error)) return reply.code(400).send({ message: 'Κάποια υπηρεσία δεν υπάρχει πλέον. Ανανέωσε τον κατάλογο.' });
        throw error;
      }
    });
  }
  if (options.schedules) {
    const schedules = options.schedules;
    app.get('/api/admin/schedules', async (request, reply) => {
      if (!await owner(request, reply)) return;
      return schedules.list();
    });
    app.put('/api/admin/schedules/:target', { bodyLimit: 16384, onRequest: sameOrigin }, async (request, reply) => {
      const user = await owner(request, reply); if (!user) return;
      const target = scheduleTargetSchema.safeParse((request.params as { target: string }).target);
      const input = scheduleInputSchema.safeParse(request.body);
      if (!target.success || !input.success) return reply.code(400).send({ message: 'Έλεγξε τις ώρες: χωρίς επικαλύψεις και με διαλείμματα μέσα στις βάρδιες.' });
      try {
        const result = await schedules.update(target.data, input.data, user.id);
        if (!result) return reply.code(409).send({ message: 'Το ωράριο άλλαξε σε άλλη σελίδα ή δεν υπάρχει πλέον. Φόρτωσε τη νεότερη έκδοση.' });
        return result;
      } catch (error) {
        const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
        if (code === '23514' || code === '23P01') return reply.code(400).send({ message: 'Οι ώρες επικαλύπτονται ή το διάλειμμα είναι εκτός βάρδιας.' });
        throw error;
      }
    });
  }
  if (options.exceptions) {
    const exceptions = options.exceptions;
    const invalidReference = (error: unknown) => error && typeof error === 'object' && 'code' in error && error.code === '23503';
    app.get('/api/admin/exceptions', async (request, reply) => {
      if (!await owner(request, reply)) return;
      return { exceptions: await exceptions.list() };
    });
    app.post('/api/admin/exceptions', { bodyLimit: 4096, onRequest: sameOrigin }, async (request, reply) => {
      const user = await owner(request, reply); if (!user) return;
      const input = exceptionInputSchema.safeParse(request.body);
      if (!input.success) return reply.code(400).send({ message: 'Έλεγξε τις ημερομηνίες, τις ώρες και τον εργαζόμενο.' });
      try { return reply.code(201).send(await exceptions.create(input.data, user.id)); }
      catch (error) { if (invalidReference(error)) return reply.code(400).send({ message: 'Ο εργαζόμενος δεν υπάρχει. Ανανέωσε τον κατάλογο.' }); throw error; }
    });
    app.patch('/api/admin/exceptions/:id', { bodyLimit: 4096, onRequest: sameOrigin }, async (request, reply) => {
      const user = await owner(request, reply); if (!user) return;
      const id = serviceIdSchema.safeParse((request.params as { id: string }).id);
      const input = exceptionUpdateSchema.safeParse(request.body);
      if (!id.success || !input.success) return reply.code(400).send({ message: 'Μη έγκυρα στοιχεία εξαίρεσης.' });
      try {
        const result = await exceptions.update(id.data, input.data, user.id);
        if (!result) return reply.code(409).send({ message: 'Η εξαίρεση άλλαξε σε άλλη σελίδα. Φόρτωσε τη νεότερη έκδοση.' });
        return result;
      } catch (error) { if (invalidReference(error)) return reply.code(400).send({ message: 'Ο εργαζόμενος δεν υπάρχει. Ανανέωσε τον κατάλογο.' }); throw error; }
    });
  }
  if (options.appointments) {
    const appointments=options.appointments;
    app.get('/api/admin/appointments',async(request,reply)=>{
      if(!await owner(request,reply))return;
      const query=appointmentCalendarQuerySchema.safeParse(request.query);if(!query.success)return reply.code(400).send({message:'Επίλεξε έγκυρη ημερομηνία.'});
      return {appointments:await appointments.list(query.data.date,{view:query.data.view,employeeId:query.data.employeeId}),employees:options.employees?await options.employees.list():[]};
    });
    app.get('/api/admin/availability',async(request,reply)=>{
      if(!await owner(request,reply))return;
      const query=availabilityQuerySchema.safeParse(request.query);if(!query.success)return reply.code(400).send({message:'Επίλεξε υπηρεσία, ημερομηνία και κουρέα.'});
      return appointments.availabilityForOwner(query.data);
    });
    app.post('/api/admin/appointments',{bodyLimit:4096,onRequest:sameOrigin},async(request,reply)=>{
      const user=await owner(request,reply);if(!user)return;
      const input=manualBookingInputSchema.safeParse(request.body);if(!input.success)return reply.code(400).send({message:'Έλεγξε τα στοιχεία του ραντεβού.'});
      const {source,...booking}=input.data;
      try{return reply.code(201).send(await appointments.create(booking,{userId:user.id,source}));}catch(error){return bookingError(error,reply);}
    });
    app.get('/api/admin/appointments/:id/reschedule-options',async(request,reply)=>{
      const user=await owner(request,reply);if(!user)return;
      const id=serviceIdSchema.safeParse((request.params as {id:string}).id),query=rescheduleQuerySchema.safeParse(request.query);
      if(!id.success||!query.success)return reply.code(400).send({message:'Επίλεξε έγκυρο ραντεβού, ημέρα και κουρέα.'});
      try{return await appointments.rescheduleOptionsForOwner(id.data,query.data,user.id);}catch(error){return bookingError(error,reply);}
    });
    app.post('/api/admin/appointments/:id/reschedule',{bodyLimit:1024,onRequest:sameOrigin},async(request,reply)=>{
      const user=await owner(request,reply);if(!user)return;
      const id=serviceIdSchema.safeParse((request.params as {id:string}).id),input=rescheduleInputSchema.safeParse(request.body);
      if(!id.success||!input.success)return reply.code(400).send({message:'Έλεγξε τα στοιχεία της αλλαγής.'});
      try{return await appointments.rescheduleForOwner(id.data,input.data,user.id);}catch(error){return bookingError(error,reply);}
    });
    app.post('/api/admin/appointments/:id/outcome',{bodyLimit:1024,onRequest:sameOrigin},async(request,reply)=>{
      const user=await owner(request,reply);if(!user)return;
      const id=serviceIdSchema.safeParse((request.params as {id:string}).id),input=appointmentOutcomeSchema.safeParse(request.body);
      if(!id.success||!input.success)return reply.code(400).send({message:'Μη έγκυρη κατάσταση.'});
      try{return await appointments.outcome(id.data,input.data.status,input.data.expectedVersion,user.id);}catch(error){return bookingError(error,reply);}
    });
    app.post('/api/admin/appointments/:id/cancel',{bodyLimit:1024,onRequest:sameOrigin},async(request,reply)=>{
      const user=await owner(request,reply);if(!user)return;
      const id=serviceIdSchema.safeParse((request.params as {id:string}).id);if(!id.success)return reply.code(400).send({message:'Μη έγκυρο ραντεβού.'});
      try{return await appointments.cancelForOwner(id.data,user.id);}catch(error){return bookingError(error,reply);}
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
