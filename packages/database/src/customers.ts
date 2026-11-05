import {BookingFailure} from './appointment-utils.js';
import type {CustomerUpdate} from '@barbershop/contracts';
import type {Database} from './index.js';
export function createCustomerRepository(database:Database){return{
 async update(id:string,input:CustomerUpdate,actorId:string){const client=await database.pool.connect();try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(73100422)');
 if(!(await client.query("SELECT id FROM staff_users WHERE id=$1 AND active AND role='owner' FOR SHARE",[actorId])).rowCount)throw new BookingFailure(403,'Δεν επιτρέπεται.');
 const result=await client.query('UPDATE customers SET name=$2,telephone=$3,email=$4,version=version+1 WHERE id=$1 AND version=$5 RETURNING id,name,telephone,email,version',[id,input.name,input.telephone,input.email||null,input.version]);if(!result.rowCount)throw new BookingFailure(409,'Η καρτέλα άλλαξε. Άνοιξέ την ξανά πριν αποθηκεύσεις.');
 await client.query('INSERT INTO customer_edit_audit(customer_id,actor_id,version) VALUES($1,$2,$3)',[id,actorId,result.rows[0].version]);await client.query('COMMIT');return result.rows[0];
 }catch(error){await client.query('ROLLBACK');if((error as {code?:string}).code==='23505')throw new BookingFailure(409,'Υπάρχει ήδη πελάτης με αυτό το όνομα και τηλέφωνο.');throw error;}finally{client.release();}},
 async search(query:string){return (await database.pool.query(`SELECT c.id,c.name,c.telephone,c.email,c.version,count(a.id)::int AS appointments,max(a.start_at) AS "lastAppointment" FROM customers c LEFT JOIN appointments a ON a.customer_id=c.id WHERE position(lower($1) in lower(c.name))>0 OR position($1 in c.telephone)>0 GROUP BY c.id ORDER BY c.name,c.id LIMIT 100`,[query])).rows;},
 async history(id:string){const customer=(await database.pool.query('SELECT id,name,telephone,email,version FROM customers WHERE id=$1',[id])).rows[0];if(!customer)return null;const appointments=(await database.pool.query('SELECT id,reference,service_name AS "serviceName",employee_name AS "employeeName",start_at AS "startAt",timezone,status,price_cents AS "priceCents" FROM appointments WHERE customer_id=$1 ORDER BY start_at DESC LIMIT 200',[id])).rows;return {customer,appointments};}
};}
export type CustomerRepository=ReturnType<typeof createCustomerRepository>;
