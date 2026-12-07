import assert from 'node:assert/strict';
import { sql } from 'drizzle-orm';
import { createAvailabilityRepository, createDatabase, type Database } from './index.js';
const url=new URL(process.env.DATABASE_URL??'');
if(url.hostname!=='127.0.0.1'||url.pathname!=='/barbershop')throw new Error('Local demo required');
const database=createDatabase(url.toString());
const rollback=new Error('Expected verification rollback');
try {
  await database.db.transaction(async tx=>{
    const identity=(await tx.execute(sql`SELECT installation_id,environment FROM installation`)).rows[0];
    assert.equal(identity.installation_id,process.env.INSTALLATION_ID);assert.equal(identity.environment,'demo');
    // All fixture setup, including temporary schedule replacement, remains inside this transaction.
    await tx.execute(sql`UPDATE calendar_exceptions SET active=false WHERE active`);
    await tx.execute(sql`UPDATE weekly_schedules SET configured=true WHERE employee_id IS NULL`);
    await tx.execute(sql`DELETE FROM weekly_schedule_periods WHERE schedule_id=(SELECT id FROM weekly_schedules WHERE employee_id IS NULL)`);
    await tx.execute(sql`INSERT INTO weekly_schedule_periods(schedule_id,weekday,kind,start_minute,end_minute) SELECT s.id,d,'work',540,1080 FROM weekly_schedules s CROSS JOIN generate_series(1,7) d WHERE s.employee_id IS NULL`);
    const service=(await tx.execute(sql`INSERT INTO services(name,duration_minutes,price_cents) VALUES ('Availability test only',30,100) RETURNING id`)).rows[0].id as string;
    const employee=(await tx.execute(sql`INSERT INTO employees(name) VALUES ('Availability test only') RETURNING id`)).rows[0].id as string;
    await tx.execute(sql`INSERT INTO employee_services(employee_id,service_id) VALUES (${employee},${service})`);
    await tx.execute(sql`UPDATE weekly_schedules SET configured=true WHERE employee_id=${employee}`);
    await tx.execute(sql`INSERT INTO weekly_schedule_periods(schedule_id,weekday,kind,start_minute,end_minute) SELECT s.id,d,'work',540,1080 FROM weekly_schedules s CROSS JOIN generate_series(1,7) d WHERE s.employee_id=${employee}`);
    const repository=createAvailabilityRepository({db:tx as unknown as Database['db']});
    const context=await repository.context();
    const tomorrow=new Date(`${context.today}T00:00:00Z`);tomorrow.setUTCDate(tomorrow.getUTCDate()+1);const date=tomorrow.toISOString().slice(0,10);
    const query={serviceId:service,date,employeeId:'any'};
    const available=await repository.availability(query);assert.equal(available.slots[0].label,'09:00');assert.equal(available.slots.at(-1)?.label,'17:30');
    await tx.execute(sql`UPDATE business_settings SET buffer_before_minutes=15,buffer_after_minutes=15`);
    const buffered=await repository.availability(query);
    assert.equal(buffered.slots[0].label,'09:15');
    assert.equal(buffered.slots.at(-1)?.label,'17:15');
    await tx.execute(sql`UPDATE services SET duration_minutes=60 WHERE id=${service}`);
    const longer=await repository.availability(query);
    assert.equal(longer.slots.at(-1)?.label,'16:45');
    assert.equal(Date.parse(longer.slots[0].endAt)-Date.parse(longer.slots[0].startAt),60*60*1000);
    await tx.execute(sql`UPDATE services SET duration_minutes=30 WHERE id=${service}`);
    await tx.execute(sql`UPDATE business_settings SET buffer_before_minutes=0,buffer_after_minutes=0`);
    await tx.execute(sql`INSERT INTO weekly_schedule_periods(schedule_id,weekday,kind,start_minute,end_minute)
      SELECT id,EXTRACT(ISODOW FROM ${date}::date)::int,'break',720,750 FROM weekly_schedules WHERE employee_id=${employee}`);
    const withBreak=(await repository.availability(query)).slots.map(slot=>slot.label);
    assert.ok(withBreak.includes('11:30')&&!withBreak.includes('11:45')&&withBreak.includes('12:30'));
    const closure=(await tx.execute(sql`INSERT INTO calendar_exceptions(employee_id,kind,start_date,end_date,all_day,reason) VALUES (${employee},'leave',${date}::date,${date}::date,true,'Test only') RETURNING id`)).rows[0].id as string;
    assert.deepEqual((await repository.availability(query)).slots,[]);
    await tx.execute(sql`UPDATE calendar_exceptions SET active=false WHERE id=${closure}`);
    assert.ok((await repository.availability(query)).slots.length);
    await tx.execute(sql`UPDATE calendar_exceptions SET active=true,employee_id=NULL,kind='closure',all_day=false,start_minute=600,end_minute=660 WHERE id=${closure}`);
    const labels=(await repository.availability(query)).slots.map(slot=>slot.label);assert.ok(!labels.includes('09:45'));assert.ok(labels.includes('11:00'));
    await tx.execute(sql`UPDATE employees SET active=false WHERE id=${employee}`);assert.deepEqual((await repository.availability(query)).slots,[]);
    throw rollback;
  });
}catch(error){if(error!==rollback)throw error;console.log('Real PostgreSQL availability verified: qualified staff, saved schedules, exact service fit, persisted buffers and durations, breaks, leave, partial closure, reactivation and inactive staff. All fixtures rolled back.');}
finally{await database.pool.end();}
