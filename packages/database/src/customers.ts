import type {Database} from './index.js';
export function createCustomerRepository(database:Database){return{
 async search(query:string){return (await database.pool.query(`SELECT c.id,c.name,c.telephone,c.email,count(a.id)::int AS appointments,max(a.start_at) AS "lastAppointment" FROM customers c LEFT JOIN appointments a ON a.customer_id=c.id WHERE position(lower($1) in lower(c.name))>0 OR position($1 in c.telephone)>0 GROUP BY c.id ORDER BY c.name,c.id LIMIT 100`,[query])).rows;},
 async history(id:string){const customer=(await database.pool.query('SELECT id,name,telephone,email FROM customers WHERE id=$1',[id])).rows[0];if(!customer)return null;const appointments=(await database.pool.query('SELECT id,reference,service_name AS "serviceName",employee_name AS "employeeName",start_at AS "startAt",timezone,status,price_cents AS "priceCents" FROM appointments WHERE customer_id=$1 ORDER BY start_at DESC LIMIT 200',[id])).rows;return {customer,appointments};}
};}
export type CustomerRepository=ReturnType<typeof createCustomerRepository>;
