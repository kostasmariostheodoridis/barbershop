import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {calendarDays,shiftCalendarDate} from '@barbershop/contracts';
import {createDatabase,createAppointmentRepository,createAvailabilityRepository,createEmployeeRepository} from './index.js';
const {database:name}=JSON.parse(await readFile(new URL('../../../.local/last-booking-test.json',import.meta.url),'utf8'));
if(typeof name!=='string'||!/^barbershop_test_[a-f0-9]{16}$/.test(name))throw new Error('Dedicated fictional test database required');
const url=new URL(process.env.DATABASE_URL??'');if(url.hostname!=='127.0.0.1'||url.pathname!=='/barbershop')throw new Error('Local master configuration required');url.pathname=`/${name}`;
const db=createDatabase(url.toString());
try{
 assert.equal((await db.pool.query('SELECT name FROM business_settings WHERE singleton')).rows[0].name,'Fictional booking tests');
 await db.pool.query('UPDATE business_settings SET cancellation_notice_minutes=0');
 const repo=createAppointmentRepository(db,'test-only-secret-with-at-least-thirty-two-characters'),availability=createAvailabilityRepository(db);
 const context=await availability.context(),anchor=shiftCalendarDate(context.today,10)!,days=calendarDays(anchor,'week'),[a,b]=context.employees;
 const service=(await db.pool.query("INSERT INTO services(name,duration_minutes,price_cents) VALUES('Fictional calendar service',30,1600) RETURNING id")).rows[0].id;
 await db.pool.query('INSERT INTO employee_services SELECT id,$1 FROM employees',[service]);
 async function book(date:string,employeeId=a.id){const slots=await availability.availability({date,employeeId,serviceId:service});return repo.create({requestId:randomUUID(),serviceId:service,employeeId,startAt:slots.slots[0].startAt,expectedPriceCents:1600,expectedDurationMinutes:30,customerName:'Fictional calendar customer',telephone:'6900000007',email:''});}
 const monday=await book(days[0]),other=await book(days[0],b.id),sunday=await book(days[6]);await book(shiftCalendarDate(days[0],-1)!);await book(shiftCalendarDate(days[6],1)!);await repo.cancel(other.managementToken);
 const week=await repo.list(anchor,{view:'week'});assert.deepEqual(week.map(row=>row.id).sort(),[monday.id,other.id,sunday.id].sort());
 assert.equal((await repo.list(days[0])).length,2);assert.deepEqual((await repo.list(anchor,{view:'week',employeeId:a.id})).map(r=>r.id).sort(),[monday.id,sunday.id].sort());
 assert.equal((await repo.list(anchor,{view:'week',employeeId:randomUUID()})).length,0);
 await db.pool.query('UPDATE employees SET active=false WHERE id=$1',[b.id]);
 try {
  const employeeList=await createEmployeeRepository(db).list();assert.equal(employeeList.find(e=>e.id===b.id)?.active,false);
  const inactive=await repo.list(anchor,{view:'week',employeeId:b.id});assert.equal(inactive[0].id,other.id);assert.equal(inactive[0].status,'cancelled');
 } finally {
  await db.pool.query('UPDATE employees SET active=true WHERE id=$1',[b.id]);
 }
 assert.ok((await availability.context()).employees.some(employee=>employee.id===b.id),'Calendar verification must preserve staff availability for later checks');
 assert.ok(!('managementToken'in week[0]));
 // Insert fictional cancelled snapshots to exercise exact interval boundaries without availability-policy limits.
 const columns=(await db.pool.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='appointments' ORDER BY ordinal_position")).rows.map(row=>row.column_name as string);
 async function boundary(start:string){const id=randomUUID();const replace:Record<string,string>={id:'$1',reference:'$2',request_id:'$3',management_token_hash:'$4',status:"'cancelled'",start_at:'$5::timestamptz',end_at:"$5::timestamptz+interval '30 minutes'",occupied_start:"$5::timestamptz-buffer_before_minutes*interval '1 minute'",occupied_end:"$5::timestamptz+interval '30 minutes'+buffer_after_minutes*interval '1 minute'"};
  await db.pool.query(`INSERT INTO appointments(${columns.map(c=>`"${c}"`).join(',')}) SELECT ${columns.map(c=>replace[c]??`"${c}"`).join(',')} FROM appointments WHERE id=$6`,[id,`CAL-${randomBytes(8).toString('hex')}`,randomUUID(),randomBytes(32).toString('hex'),start,monday.id]);return id;}
 for(const [day,start,end] of [['2027-03-28','2027-03-21T22:00:00Z','2027-03-28T21:00:00Z'],['2027-10-31','2027-10-24T21:00:00Z','2027-10-31T22:00:00Z']]){
  const stamp=(instant:string,minutes:number)=>new Date(Date.parse(instant)+minutes*60000).toISOString();
  const excludedBefore=await boundary(stamp(start,-30)),crossingStart=await boundary(stamp(start,-15)),crossingEnd=await boundary(stamp(end,-15)),excludedAfter=await boundary(end);
  const result=await repo.list(day,{view:'week',employeeId:a.id});const ids=result.map(row=>row.id);assert.ok(ids.includes(crossingStart));assert.ok(ids.includes(crossingEnd));assert.ok(!ids.includes(excludedBefore));assert.ok(!ids.includes(excludedAfter));
  const sundayRows=await repo.list(day);assert.ok(sundayRows.some(row=>row.id===crossingEnd));
 }
 console.log('Calendar checks passed: Monday/Sunday boundaries, neighboring weeks excluded, legacy daily view, per-employee filtering, inactive staff/history, unknown employee empty result, private-token omission, midnight-crossing appointments and half-open spring/fall DST weeks. Master unchanged.');
}finally{await db.pool.end();}
