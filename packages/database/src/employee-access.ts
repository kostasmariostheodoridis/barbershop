import type {Database} from './index.js';
import {hashPassword} from './password.js';
import {BookingFailure} from './appointment-utils.js';
export function createEmployeeAccess(database:Database){return{
 async save(actorId:string,employeeId:string,username:string,password:string,active:boolean){
  const hash=await hashPassword(password),client=await database.pool.connect();try{await client.query('BEGIN');
   if(!(await client.query("SELECT id FROM staff_users WHERE id=$1 AND active AND role='owner' FOR SHARE",[actorId])).rowCount)throw new BookingFailure(403,'Δεν επιτρέπεται.');
   if(!(await client.query('SELECT id FROM employees WHERE id=$1 FOR SHARE',[employeeId])).rowCount)throw new BookingFailure(404,'Ο εργαζόμενος δεν βρέθηκε.');
   const account=(await client.query("INSERT INTO staff_users(username,password_hash,role,employee_id,active) VALUES($1,$2,'employee',$3,$4) ON CONFLICT(employee_id) DO UPDATE SET username=EXCLUDED.username,password_hash=EXCLUDED.password_hash,active=EXCLUDED.active WHERE staff_users.role='employee' RETURNING id",[username,hash,employeeId,active])).rows[0];
   if(!account)throw new BookingFailure(409,'Ο λογαριασμός δεν μπορεί να αλλάξει.');
   await client.query('DELETE FROM staff_sessions WHERE user_id=$1',[account.id]);await client.query('INSERT INTO employee_account_audit(actor_id,employee_id) VALUES($1,$2)',[actorId,employeeId]);await client.query('COMMIT');return {ok:true};
  }catch(error){await client.query('ROLLBACK');if((error as {code?:string}).code==='23505')throw new BookingFailure(409,'Το όνομα χρήστη χρησιμοποιείται ήδη.');throw error;}finally{client.release();}
 },
 async own(userId:string,date:string){
  const result=await database.pool.query(`SELECT a.id,a.reference,a.customer_name AS "customerName",a.service_name AS "serviceName",a.start_at AS "startAt",a.end_at AS "endAt",a.status,b.timezone
   FROM staff_users u JOIN employees e ON e.id=u.employee_id CROSS JOIN business_settings b JOIN appointments a ON a.employee_id=e.id
   WHERE u.id=$1 AND u.role='employee' AND u.active AND e.active AND b.singleton
   AND a.end_at>($2::date::timestamp AT TIME ZONE b.timezone) AND a.start_at<(($2::date+1)::timestamp AT TIME ZONE b.timezone)
   ORDER BY a.start_at`,[userId,date]);return result.rows;
 }
};}
export type EmployeeAccess=ReturnType<typeof createEmployeeAccess>;
