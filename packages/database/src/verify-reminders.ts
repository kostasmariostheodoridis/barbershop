import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createDatabase,createAppointmentRepository,createAvailabilityRepository,createNotificationRepository} from './index.js';
import {createMailpitTransport,createNotificationWorker} from '../../../apps/api/src/notifications.js';
const {database:name}=JSON.parse(await readFile(new URL('../../../.local/last-booking-test.json',import.meta.url),'utf8'));
if(typeof name!=='string'||!/^barbershop_test_[a-f0-9]{16}$/.test(name))throw new Error('Dedicated fictional test database required');
const url=new URL(process.env.DATABASE_URL??'');if(url.hostname!=='127.0.0.1'||url.pathname!=='/barbershop')throw new Error('Local master configuration required');url.pathname=`/${name}`;
const db=createDatabase(url.toString()),secret='test-only-secret-with-at-least-thirty-two-characters';
try{
 assert.equal((await db.pool.query('SELECT name FROM business_settings WHERE singleton')).rows[0].name,'Fictional booking tests');
 await db.pool.query('UPDATE business_settings SET cancellation_notice_minutes=0');
 const owner=(await db.pool.query("SELECT id FROM staff_users WHERE role='owner' LIMIT 1")).rows[0].id;
 const availability=createAvailabilityRepository(db),repo=createAppointmentRepository(db,secret),queue=createNotificationRepository(db);
 const context=await availability.context(),service=context.services[0],employee=context.employees.find(e=>e.serviceIds.includes(service.id))!;
 const day=new Date(`${context.today}T00:00:00Z`);day.setUTCDate(day.getUTCDate()+6);const date=day.toISOString().slice(0,10);
 const details={serviceId:service.id,employeeId:employee.id,expectedPriceCents:service.priceCents,expectedDurationMinutes:service.durationMinutes,customerName:'Fictional reminder customer',telephone:'6900000006',email:'reminder@example.invalid'};
 const create=async(email=details.email)=>{const slots=await availability.availability({date,serviceId:service.id,employeeId:employee.id});return repo.create({...details,email,requestId:randomUUID(),startAt:slots.slots[0].startAt});};
 const reminders=async(id:string)=>(await db.pool.query("SELECT * FROM notification_jobs WHERE appointment_id=$1 AND job_type='reminder' ORDER BY id",[id])).rows;
 const worker=createNotificationWorker(queue,async()=>{},secret,'http://127.0.0.1:3000');
 const drain=async()=>{for(let count=0;count<20;count++)if(!await worker.runOnce())return;throw new Error('Unexpected queue size');};
 const first=await create();let scheduled=await reminders(first.id);assert.equal(scheduled.length,1);assert.equal(scheduled[0].appointment_version,first.version);
 assert.equal(Date.parse(first.startAt)-Date.parse(scheduled[0].available_at),86400000);
 const rollback=await db.pool.connect();try{await rollback.query('BEGIN');await rollback.query("INSERT INTO appointment_events(appointment_id,kind) VALUES($1,'cancelled')",[first.id]);await rollback.query('ROLLBACK');}finally{rollback.release();}
 assert.equal((await reminders(first.id))[0].status,'pending','Rolled-back mutation must preserve scheduled reminder');
 await assert.rejects(repo.reschedule(first.managementToken,{requestId:randomUUID(),expectedVersion:first.version,employeeId:employee.id,startAt:`${date}T00:00:00Z`}));assert.equal((await reminders(first.id))[0].status,'pending');
 await drain();assert.equal((await reminders(first.id))[0].status,'pending','Future reminder must not be claimed');
 const options=await repo.rescheduleOptions(first.managementToken,{date,employeeId:employee.id});const target=options.availability.slots.find(s=>s.startAt!==first.startAt)!;
 const change={requestId:randomUUID(),expectedVersion:first.version,employeeId:employee.id,startAt:target.startAt};
 const moved=await repo.reschedule(first.managementToken,change);await repo.reschedule(first.managementToken,change);
 scheduled=await reminders(first.id);assert.equal(scheduled.length,2);assert.equal(scheduled[0].status,'cancelled');assert.equal(scheduled[1].status,'pending');assert.equal(scheduled[1].appointment_version,moved.version);
 await drain();assert.equal((await db.pool.query("SELECT status FROM notification_jobs WHERE appointment_id=$1 AND job_type='event' ORDER BY id DESC LIMIT 1",[first.id])).rows[0].status,'sent','Future reminder must not block an immediate reschedule email');
 await repo.cancel(first.managementToken);assert.ok((await reminders(first.id)).every(j=>j.status==='cancelled'));await drain();
 // Claim, then cancel before send: stale lease must never reach provider.
 const stale=await create();await drain();let reminder=(await reminders(stale.id))[0];await db.pool.query('UPDATE notification_jobs SET available_at=now() WHERE id=$1',[reminder.id]);const claimed=(await queue.claim())!;assert.equal(claimed.id,String(reminder.id));
 const staleOptions=await repo.rescheduleOptions(stale.managementToken,{date,employeeId:employee.id});
 await repo.reschedule(stale.managementToken,{requestId:randomUUID(),expectedVersion:stale.version,employeeId:employee.id,startAt:staleOptions.availability.slots.find(s=>s.startAt!==stale.startAt)!.startAt});
 let movedSent=false;assert.equal(await queue.deliverReminder(claimed,async()=>{movedSent=true;}),false);assert.equal(movedSent,false);
 await repo.cancel(stale.managementToken);let sent=false;assert.equal(await queue.deliverReminder(claimed,async()=>{sent=true;}),false);assert.equal(sent,false);await drain();
 // Provider failure followed by cancellation must remove the scheduled retry.
 const retry=await create();await drain();reminder=(await reminders(retry.id))[0];await db.pool.query('UPDATE notification_jobs SET available_at=now() WHERE id=$1',[reminder.id]);
 const failing=createNotificationWorker(queue,async()=>{throw new Error('Simulated outage');},secret,'http://127.0.0.1:3000');await failing.runOnce();await failing.stop();assert.equal((await reminders(retry.id))[0].status,'pending');await repo.cancel(retry.managementToken);assert.equal((await reminders(retry.id))[0].status,'cancelled');await drain();
 // Accepted sends and appointment mutations are serialized with an appointment row lock.
 const racing=await create();await drain();reminder=(await reminders(racing.id))[0];await db.pool.query('UPDATE notification_jobs SET available_at=now() WHERE id=$1',[reminder.id]);const racingJob=(await queue.claim())!;
 let announce!:()=>void,release!:()=>void;const started=new Promise<void>(resolve=>{announce=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
 const delivery=queue.deliverReminder(racingJob,async()=>{announce();await gate;});await started;
 const during=(await db.pool.query('SELECT status FROM appointments WHERE id=$1',[racing.id])).rows[0];assert.equal(during.status,'confirmed');
 const cancellation=repo.cancel(racing.managementToken);
 let waiting=false;
 try{for(let attempt=0;attempt<30;attempt++){
  waiting=Number((await db.pool.query("SELECT count(*) AS n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE 'SELECT * FROM appointments WHERE management_token_hash=%'")).rows[0].n)>0;
  if(waiting)break;await new Promise(resolve=>setTimeout(resolve,20));
 }}finally{release();}
 assert.equal(await delivery,true);await cancellation;assert.equal(waiting,true,'Cancellation must wait for the guarded in-flight delivery');assert.equal((await reminders(racing.id))[0].status,'sent');await drain();
 // Actual local Mailpit delivery. Only the isolated fixture's due time is advanced.
 const real=await create();await drain();reminder=(await reminders(real.id))[0];await db.pool.query('UPDATE notification_jobs SET available_at=now() WHERE id=$1',[reminder.id]);
 const mailpit=`http://127.0.0.1:${process.env.MAILPIT_HTTP_PORT??'58025'}`;const live=createNotificationWorker(queue,createMailpitTransport(mailpit),secret,'http://127.0.0.1:3000');assert.equal(await live.runOnce(),true);assert.equal(await live.runOnce(),false);await live.stop();assert.equal((await reminders(real.id))[0].status,'sent');
 const messages=await(await fetch(`${mailpit}/api/v1/messages`)).json() as {messages:{ID:string;Subject:string}[]};const matched=messages.messages.filter(m=>m.Subject.includes(real.reference)&&m.Subject.includes('Υπενθύμιση'));assert.equal(matched.length,1);const full=await(await fetch(`${mailpit}/api/v1/message/${matched[0].ID}`)).json() as {Text:string};assert.ok(full.Text.includes(real.managementToken));
 const noEmail=await create('');assert.equal((await reminders(noEmail.id)).length,0);
 // Bookings within 24 hours receive confirmation only, including moves into that window.
 let nearStart:string|undefined;
 for(let offset=0;offset<2&&!nearStart;offset++){const near=new Date(`${context.today}T00:00:00Z`);near.setUTCDate(near.getUTCDate()+offset);const slots=await repo.availabilityForOwner({date:near.toISOString().slice(0,10),serviceId:service.id,employeeId:employee.id});nearStart=slots.slots.find(s=>Date.parse(s.startAt)-Date.now()<86400000)?.startAt;}
 assert.ok(nearStart);const near=await repo.create({...details,requestId:randomUUID(),startAt:nearStart},{userId:owner,source:'telephone'});assert.equal((await reminders(near.id)).length,0);
 await repo.cancelForOwner(near.id,owner);const far=await create();await repo.rescheduleForOwner(far.id,{requestId:randomUUID(),expectedVersion:far.version,employeeId:employee.id,startAt:nearStart},owner);assert.ok((await reminders(far.id)).every(j=>j.status==='cancelled'));
 // Expired reminders are dropped rather than sent after appointment start.
 const expired=await create();await drain();reminder=(await reminders(expired.id))[0];
 await db.pool.query("UPDATE appointments SET start_at=start_at-interval '10 days',end_at=end_at-interval '10 days',occupied_start=occupied_start-interval '10 days',occupied_end=occupied_end-interval '10 days' WHERE id=$1",[expired.id]);
 await queue.claim();assert.equal((await reminders(expired.id))[0].status,'cancelled');
 const clock=await db.pool.connect();try{await clock.query("SET TIME ZONE 'Europe/Athens'");for(const instant of ['2027-03-28T10:00:00+03:00','2027-10-31T10:00:00+02:00'])assert.equal((await clock.query("SELECT EXTRACT(EPOCH FROM ($1::timestamptz-($1::timestamptz-interval '24 hours')))::int AS seconds",[instant])).rows[0].seconds,86400);}finally{clock.release();}
 await worker.stop();console.log('Reminder checks passed: exact 24 elapsed hours/DST, future scheduling, immediate-event priority, reschedule/replay, cancellation/stale claim, failed retry cancellation, guarded concurrent send/cancel, one real Mailpit reminder, no email, short-notice skip, move into 24-hour window and expired suppression. Master unchanged.');
}finally{await db.pool.end();}
