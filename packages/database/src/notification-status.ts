import {createDatabase} from './index.js';
const url=new URL(process.env.DATABASE_URL??'');
if(url.hostname!=='127.0.0.1'||url.pathname!=='/barbershop')throw new Error('Local master configuration required');
const database=createDatabase(url.toString());
try{
 const identity=(await database.pool.query('SELECT installation_id FROM installation WHERE singleton')).rows[0];
 if(!process.env.INSTALLATION_ID||identity?.installation_id!==process.env.INSTALLATION_ID)throw new Error('Installation mismatch');
 const rows=await database.pool.query('SELECT status,count(*)::int AS count FROM notification_jobs GROUP BY status ORDER BY status');
 console.log('Local notification queue (counts only; no customer data):');
 console.log(JSON.stringify(Object.fromEntries(['pending','processing','sent','failed','cancelled'].map(status=>[status,rows.rows.find(row=>row.status===status)?.count??0]))));
}finally{await database.pool.end();}
