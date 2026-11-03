import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createDatabase, createExceptionRepository } from './index.js';
const url = new URL(process.env.DATABASE_URL ?? '');
if (url.hostname !== '127.0.0.1' || url.pathname !== '/barbershop') throw new Error('Local demo required');
const database = createDatabase(url.toString());const client = await database.pool.connect();
try {
  await client.query('BEGIN');
  const identity = (await client.query('SELECT installation_id, environment FROM installation')).rows[0];
  assert.equal(identity.installation_id, process.env.INSTALLATION_ID);assert.equal(identity.environment,'demo');
  const owner = (await client.query("SELECT id FROM staff_users WHERE role='owner' LIMIT 1")).rows[0].id;
  const employees = await client.query("INSERT INTO employees(name) VALUES ('Temporary schedule A'), ('Temporary schedule B') RETURNING id");
  const [a,b] = employees.rows.map(row => row.id as string);
  const weeklyBefore = await client.query('SELECT * FROM weekly_schedules ORDER BY id');
  const periodsBefore = await client.query('SELECT * FROM weekly_schedule_periods ORDER BY id');
  const repository = createExceptionRepository({ pool: client });
  const input = { target: 'business', kind: 'holiday' as const, startDate: '2026-12-25', endDate: '2026-12-25', allDay: true, startMinute: null, endMinute: null, reason: 'Transactional test only', active: true };
  const holiday = await repository.create(input, owner);
  const leave = await repository.create({ ...input, kind: 'leave', target: a, startDate: '2026-12-28', endDate: '2026-12-30' }, owner);
  const partial = await repository.create({ ...input, kind: 'closure', target: b, allDay: false, startMinute: 900, endMinute: 960 }, owner);
  const found = await repository.list();
  assert.equal(found.find(row => row.id === leave.id)?.target, a);
  assert.equal(found.find(row => row.id === partial.id)?.startMinute,900);
  assert.equal(found.find(row => row.id === holiday.id)?.startDate,'2026-12-25');
  assert.equal((await repository.update(holiday.id, { ...input, version: 1, active: false }, owner))?.version,2);
  assert.equal(await repository.update(holiday.id, { ...input, version: 1 }, owner),null);
  for (const [invalid,code] of [[{ ...input, kind:'leave' as const },'23514'],[{ ...input, endDate:'2026-12-24' },'23514'],[{ ...input, kind:'closure' as const, allDay:false, startMinute:900, endMinute:960, endDate:'2026-12-26' },'23514'],[{ ...input, kind:'leave' as const,target:randomUUID() },'23503']] as const) {
    await client.query('SAVEPOINT invalid_exception');
    await assert.rejects(repository.create(invalid,owner),(error:unknown)=>(error as {code:string}).code===code);
    await client.query('ROLLBACK TO SAVEPOINT invalid_exception');
  }
  assert.deepEqual((await client.query('SELECT * FROM weekly_schedules ORDER BY id')).rows,weeklyBefore.rows);
  assert.deepEqual((await client.query('SELECT * FROM weekly_schedule_periods ORDER BY id')).rows,periodsBefore.rows);
  const audit=await client.query('SELECT count(*)::int AS count FROM admin_audit WHERE entity_id=ANY($1::uuid[])',[[holiday.id,leave.id,partial.id]]);assert.equal(audit.rows[0].count,4);
  await client.query('ROLLBACK');
  assert.equal((await client.query('SELECT id FROM calendar_exceptions WHERE id=$1',[holiday.id])).rowCount,0);
  console.log('PostgreSQL exceptions verified: holiday, leave range, part-day closure, cancellation, stale version, SQL constraints, atomic audit, separate employee scopes and unchanged weekly base schedules. All test records rolled back.');
} finally {await client.query('ROLLBACK');client.release();await database.pool.end();}
