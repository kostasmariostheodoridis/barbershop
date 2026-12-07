import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {createDatabase,createEmployeeAccess,createAuthRepository,createAvailabilityRepository} from './index.js';
const {database:name}=JSON.parse(await readFile(new URL('../../../.local/last-booking-test.json',import.meta.url),'utf8'));assert.match(name,/^barbershop_test_[a-f0-9]{16}$/);const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,'127.0.0.1');url.pathname='/'+name;const db=createDatabase(url.toString());
try{
 assert.equal((await db.pool.query('SELECT name FROM business_settings')).rows[0].name,'Fictional booking tests');
 const access=createEmployeeAccess(db),auth=createAuthRepository(db);const owner=(await db.pool.query("SELECT id FROM staff_users WHERE role='owner'")).rows[0].id;const employees=(await db.pool.query('SELECT id FROM employees ORDER BY id')).rows;
 await access.save(owner,employees[0].id,'fictional_staff','Fictional-password-123',true);const user=(await auth.findUser('fictional_staff'))!;assert.equal(user.role,'employee');
 const today=(await createAvailabilityRepository(db).context()).today;const date=new Date(today+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+1);const rows=await access.own(user.id,date.toISOString().slice(0,10));assert.ok(rows.length);const expected=(await db.pool.query('SELECT id FROM appointments WHERE employee_id=$1',[employees[0].id])).rows.map(r=>r.id);assert.ok(rows.every(r=>expected.includes(r.id)));assert.ok(rows.every(r=>!('telephone'in r)&&!('managementToken'in r)));
 await assert.rejects(access.save(user.id,employees[1].id,'intruder','Fictional-password-123',true));
 const hash=randomBytes(32).toString('hex');await auth.createSession(hash,user.id,new Date(Date.now()+60000));assert.ok(await auth.getSession(hash));await access.save(owner,employees[0].id,'fictional_staff','Changed-password-123',true);assert.equal(await auth.getSession(hash),null);
 await db.pool.query('UPDATE employees SET active=false WHERE id=$1',[employees[0].id]);
 try {
  assert.equal(await auth.findUser('fictional_staff'),null);assert.deepEqual(await access.own(user.id,today),[]);
 } finally {
  await db.pool.query('UPDATE employees SET active=true WHERE id=$1',[employees[0].id]);
 }
 console.log('Employee isolation, private-field omission, owner-only provisioning, session revocation and inactive employee checks passed.');
}finally{await db.pool.end();}
