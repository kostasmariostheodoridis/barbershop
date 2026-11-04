import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createDatabase,createAppointmentRepository,createAvailabilityRepository,createNotificationRepository,notificationPayloadSchema} from './index.js';
import {createMailpitTransport,createNotificationWorker} from '../../../apps/api/src/notifications.js';
const {database:name}=JSON.parse(await readFile(new URL('../../../.local/last-booking-test.json',import.meta.url),'utf8'));
if(typeof name!=='string'||!/^barbershop_test_[a-f0-9]{16}$/.test(name))throw new Error('Dedicated fictional test database required');
const url=new URL(process.env.DATABASE_URL??'');if(url.hostname!=='127.0.0.1'||url.pathname!=='/barbershop')throw new Error('Local configuration required');url.pathname=`/${name}`;
const db=createDatabase(url.toString()),secret='test-only-secret-with-at-least-thirty-two-characters';
const mailpit=`http://127.0.0.1:${process.env.MAILPIT_HTTP_PORT??'58025'}`;
try{
 assert.equal((await db.pool.query('SELECT name FROM business_settings WHERE singleton')).rows[0].name,'Fictional booking tests');
 await db.pool.query('UPDATE business_settings SET cancellation_notice_minutes=0');
 const availability=createAvailabilityRepository(db),appointments=createAppointmentRepository(db,secret),queue=createNotificationRepository(db);
 const context=await availability.context();const day=new Date(`${context.today}T00:00:00Z`);day.setUTCDate(day.getUTCDate()+4);const date=day.toISOString().slice(0,10);
 const service=context.services[0],employee=context.employees.find(e=>e.serviceIds.includes(service.id))!;
 const available=await availability.availability({date,serviceId:service.id,employeeId:employee.id});
 const input={requestId:randomUUID(),serviceId:service.id,employeeId:employee.id,startAt:available.slots[0].startAt,expectedPriceCents:service.priceCents,expectedDurationMinutes:service.durationMinutes,customerName:'Fictional notification customer',telephone:'6900000004',email:'fictional@example.invalid'};
 const first=await appointments.create(input);await appointments.create(input);
 assert.equal((await db.pool.query('SELECT count(*)::int n FROM notification_jobs WHERE appointment_id=$1 AND job_type=$$event$$',[first.id])).rows[0].n,1);
 const options=await appointments.rescheduleOptions(first.managementToken,{date,employeeId:employee.id});const target=options.availability.slots.find(s=>s.startAt!==first.startAt)!;
 const change={requestId:randomUUID(),expectedVersion:first.version,employeeId:employee.id,startAt:target.startAt};
 const moved=await appointments.reschedule(first.managementToken,change);await appointments.reschedule(first.managementToken,change);await appointments.cancel(first.managementToken);await appointments.cancel(first.managementToken);
 const jobs=await db.pool.query('SELECT id::text,payload FROM notification_jobs WHERE appointment_id=$1 AND job_type=$$event$$ ORDER BY id',[first.id]);assert.equal(jobs.rowCount,3);
 assert.deepEqual(jobs.rows.map(j=>notificationPayloadSchema.parse(j.payload).kind),['created','rescheduled','cancelled']);assert.notEqual(jobs.rows[0].payload.startAt,jobs.rows[1].payload.startAt);
 // Failed transactions must not leave notification work behind.
 const client=await db.pool.connect();try{await client.query('BEGIN');await client.query("INSERT INTO appointment_events(appointment_id,kind) VALUES($1,'cancelled')",[first.id]);await client.query('ROLLBACK');}finally{client.release();}
 assert.equal((await db.pool.query('SELECT count(*)::int n FROM notification_jobs WHERE appointment_id=$1 AND job_type=$$event$$',[first.id])).rows[0].n,3);
 const [claimA,claimB]=await Promise.all([queue.claim(),queue.claim()]);const claimed=[claimA,claimB].filter(j=>j!==null);assert.equal(claimed.length,1,'Only the earliest event for an appointment can be claimed');
 const job=claimed[0]!;
 await queue.failed(job);const retried=(await db.pool.query('SELECT status,attempts,last_error,available_at>now() delayed FROM notification_jobs WHERE id=$1',[job.id])).rows[0];assert.equal(retried.status,'pending');assert.equal(retried.attempts,1);assert.equal(retried.delayed,true);assert.equal(retried.last_error,'delivery_failed');
 // Simulate a worker crash: an expired lease can be reclaimed; stale acknowledgement cannot consume it.
 await db.pool.query("UPDATE notification_jobs SET status='processing',lease_until=now()-interval '1 second' WHERE id=$1",[job.id]);const recovered=(await queue.claim())!;assert.equal(recovered.id,job.id);await queue.sent(job);assert.equal((await db.pool.query('SELECT status FROM notification_jobs WHERE id=$1',[job.id])).rows[0].status,'processing');
 await queue.failed(recovered);await db.pool.query('UPDATE notification_jobs SET available_at=now() WHERE id=$1',[job.id]);
 const worker=createNotificationWorker(queue,createMailpitTransport(mailpit),secret,'http://127.0.0.1:3000');
 for(let count=0;count<3;count++)assert.equal(await worker.runOnce(),true);assert.equal(await worker.runOnce(),false);await worker.stop();
 assert.equal((await db.pool.query("SELECT count(*)::int n FROM notification_jobs WHERE appointment_id=$1 AND job_type=$$event$$ AND status='sent'",[first.id])).rows[0].n,3);
 const messages=await(await fetch(`${mailpit}/api/v1/messages`)).json() as {messages:{ID:string;Subject:string}[]};const matching=messages.messages.filter(m=>m.Subject.includes(first.reference));assert.equal(matching.length,3);
 for(const message of matching){const full=await(await fetch(`${mailpit}/api/v1/message/${message.ID}`)).json() as {Text:string};assert.ok(full.Text.includes(first.managementToken));assert.ok(full.Text.includes('ΔΟΚΙΜΑΣΤΙΚΟ EMAIL'));}
 const secondSlots=await availability.availability({date,serviceId:service.id,employeeId:employee.id});const second=await appointments.create({...input,requestId:randomUUID(),startAt:secondSlots.slots[0].startAt,email:''});
 assert.equal((await db.pool.query('SELECT count(*)::int n FROM notification_jobs WHERE appointment_id=$1 AND job_type=$$event$$',[second.id])).rows[0].n,0);
 // A permanently unavailable provider exhausts retries without affecting appointment state.
 const thirdSlots=await availability.availability({date,serviceId:service.id,employeeId:employee.id});const third=await appointments.create({...input,requestId:randomUUID(),startAt:thirdSlots.slots[0].startAt});
 const failing=createNotificationWorker(queue,async()=>{throw new Error('Simulated provider outage');},secret,'http://127.0.0.1:3000');
 for(let count=0;count<5;count++){await db.pool.query('UPDATE notification_jobs SET available_at=now() WHERE appointment_id=$1 AND job_type=$$event$$',[third.id]);assert.equal(await failing.runOnce(),true);}assert.equal(await failing.runOnce(),false);await failing.stop();
 assert.equal((await db.pool.query('SELECT status,attempts FROM notification_jobs WHERE appointment_id=$1 AND job_type=$$event$$',[third.id])).rows[0].status,'failed');assert.equal((await appointments.receipt(third.managementToken))?.status,'confirmed');
 assert.equal((await appointments.receipt(first.managementToken))?.status,'cancelled');assert.equal(moved.managementToken,first.managementToken);
 console.log('Notification checks passed: transactional snapshots/rollback, no-email skip, idempotent events, concurrent workers/order, retry backoff, lease recovery/stale acknowledgement, durable failure after 5 attempts, and 3 actual Greek Mailpit messages with stable private link. No master bookings changed; fictional messages retained locally.');
}finally{await db.pool.end();}
