import assert from 'node:assert/strict';
import { createDatabase, type Database } from './index.js';
import { createScheduleRepository } from './schedules.js';
const url = new URL(process.env.DATABASE_URL ?? '');
if (url.hostname !== '127.0.0.1' || url.pathname !== '/barbershop') throw new Error('Local demo required');
const database = createDatabase(url.toString()); const client = await database.pool.connect();
try {
  await client.query('BEGIN');
  const identity = (await client.query('SELECT installation_id, environment FROM installation')).rows[0];
  assert.equal(identity.installation_id, process.env.INSTALLATION_ID); assert.equal(identity.environment, 'demo');
  const owner = (await client.query("SELECT id FROM staff_users WHERE role='owner' LIMIT 1")).rows[0].id;
  // The repository's inner transactions become savepoints so the entire test can roll back.
  const pool = {
    query: client.query.bind(client),
    async connect() { return {
      async query(text: string, values?: unknown[]) {
        if (text === 'BEGIN') return client.query('SAVEPOINT schedule_repository_test');
        if (text === 'COMMIT') {
          await client.query('SET CONSTRAINTS ALL IMMEDIATE'); await client.query('SET CONSTRAINTS ALL DEFERRED');
          return client.query('RELEASE SAVEPOINT schedule_repository_test');
        }
        if (text === 'ROLLBACK') {
          await client.query('ROLLBACK TO SAVEPOINT schedule_repository_test'); return client.query('RELEASE SAVEPOINT schedule_repository_test');
        }
        return client.query(text, values);
      }, release() {},
    }; },
  } as unknown as Database['pool'];
  const repository = createScheduleRepository({ pool });
  const initial = await repository.list();
  const business = initial.schedules.find(s => s.target === 'business')!;
  const periods = [
    { weekday: 1, kind: 'work' as const, startMinute: 540, endMinute: 1080 },
    { weekday: 1, kind: 'break' as const, startMinute: 780, endMinute: 810 },
  ];
  let result = await repository.update('business', { version: business.version, periods }, owner);
  assert.equal(result?.version, business.version + 1);
  assert.equal(await repository.update('business', { version: business.version, periods: [] }, owner), null);
  const version = result!.version;
  for (const [invalid, expected] of [
    [[periods[0], { ...periods[0], startMinute: 600 }], '23P01'],
    [[periods[0], { ...periods[1], endMinute: 1200 }], '23514'],
  ] as const) {
    await assert.rejects(repository.update('business', { version, periods: [...invalid] }, owner), (error: unknown) => (error as { code: string }).code === expected);
    const unchanged = (await repository.list()).schedules.find(s => s.target === 'business')!;
    assert.equal(unchanged.version, version); assert.deepEqual(unchanged.periods, periods);
  }
  const fixture = await client.query("INSERT INTO employees(name) VALUES ('Temporary schedule test') RETURNING id");
  const employeeSchedule = (await repository.list()).schedules.find(s => s.target === fixture.rows[0].id)!;
  assert.deepEqual(employeeSchedule.periods, []);
  assert.equal(employeeSchedule.configured, false);
  const personalPeriods = [{ ...periods[0], weekday: 2, startMinute: 600, endMinute: 960 }, { ...periods[1], weekday: 2 }];
  await repository.update(employeeSchedule.target, { version: employeeSchedule.version, periods: personalPeriods }, owner);
  // A new repository read reloads the same saved base by employee identity, not UI state.
  const reloaded = await createScheduleRepository({ pool }).list();
  const personal = reloaded.schedules.find(s => s.target === employeeSchedule.target)!;
  assert.equal(personal.configured, true); assert.deepEqual(personal.periods, personalPeriods);
  for (const original of initial.schedules.filter(s => s.target !== 'business')) {
    assert.deepEqual(reloaded.schedules.find(s => s.target === original.target), original);
  }
  assert.deepEqual(reloaded.schedules.find(s => s.target === 'business')!.periods, periods);
  const destination = (await client.query('SELECT id FROM weekly_schedules WHERE employee_id=$1', [fixture.rows[0].id])).rows[0].id;
  await client.query('SAVEPOINT move_work_test');
  await client.query("UPDATE weekly_schedule_periods SET schedule_id=$1 WHERE schedule_id=(SELECT id FROM weekly_schedules WHERE employee_id IS NULL) AND kind='work'", [destination]);
  await assert.rejects(client.query('SET CONSTRAINTS ALL IMMEDIATE'), (error: unknown) => (error as { code: string }).code === '23514');
  await client.query('ROLLBACK TO SAVEPOINT move_work_test');
  result = await repository.update('business', { version, periods: [] }, owner); assert.ok(result);
  assert.deepEqual((await repository.list()).schedules.find(s => s.target === 'business')!.periods, []);
  await client.query('ROLLBACK');
  console.log('PostgreSQL weekly schedules verified: save, stale version, closed week, overlap exclusion, deferred break containment, cross-schedule move protection and automatic employee schedule, saved personal-base reloading and employee isolation. All changes rolled back.');
} finally { await client.query('ROLLBACK'); client.release(); await database.pool.end(); }
