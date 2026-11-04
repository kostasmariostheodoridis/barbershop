import assert from 'node:assert/strict';
import {createDatabase} from './index.js';
import {weeklyPeriodsSchema} from '@barbershop/contracts';
const url=new URL(process.env.DATABASE_URL??'');
if(!['127.0.0.1','localhost'].includes(url.hostname)||url.pathname!=='/barbershop'||url.port!==(process.env.POSTGRES_PORT??'55432'))throw new Error('Recognized local demonstration database required');
const database=createDatabase(url.toString());const client=await database.pool.connect();
try{
 await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(73100422)');
 const identity=(await client.query('SELECT installation_id,environment FROM installation WHERE singleton')).rows[0];
 assert.equal(identity?.installation_id,process.env.INSTALLATION_ID);assert.equal(identity?.environment,'demo');
 assert.equal((await client.query('SELECT is_demo FROM business_settings WHERE singleton')).rows[0]?.is_demo,true);
 const business=(await client.query('SELECT id,configured FROM weekly_schedules WHERE employee_id IS NULL')).rows[0];
 if(!business?.configured)throw new Error('Save the business schedule first');
 const periods=weeklyPeriodsSchema.parse((await client.query('SELECT weekday,kind,start_minute AS "startMinute",end_minute AS "endMinute" FROM weekly_schedule_periods WHERE schedule_id=$1 ORDER BY weekday,start_minute',[business.id])).rows);
 if(!periods.some(period=>period.kind==='work'))throw new Error('Business schedule has no working periods');
 const owner=(await client.query("SELECT id FROM staff_users WHERE active AND role='owner' ORDER BY created_at LIMIT 1")).rows[0];if(!owner)throw new Error('Owner initialization required');
 const targets=await client.query(`SELECT w.id,w.version,e.id AS employee_id FROM weekly_schedules w JOIN employees e ON e.id=w.employee_id
  WHERE NOT w.configured AND w.version=1 AND e.active AND e.name=ANY($1::text[])
  AND NOT EXISTS(SELECT 1 FROM weekly_schedule_periods p WHERE p.schedule_id=w.id)`,[['Νίκος — δοκιμαστικός κουρέας','Γιώργος — δοκιμαστικός κουρέας']]);
 for(const row of targets.rows){
  await client.query('INSERT INTO weekly_schedule_periods(schedule_id,weekday,kind,start_minute,end_minute) SELECT $1,weekday,kind,start_minute,end_minute FROM weekly_schedule_periods WHERE schedule_id=$2',[row.id,business.id]);
  await client.query('UPDATE weekly_schedules SET configured=true,version=version+1 WHERE id=$1',[row.id]);
  await client.query("INSERT INTO admin_audit(user_id,action,entity_id,details) VALUES ($1,'schedule.updated',$2,$3::jsonb)",[owner.id,row.id,JSON.stringify({target:row.employee_id,version:row.version+1,source:'initial-fictional-demo-business-copy',periods})]);
 }
 await client.query('COMMIT');console.log(`Initialized ${targets.rowCount} empty fictional demo staff schedules from the saved business schedule. Existing configured schedules were preserved.`);
}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();await database.pool.end();}
