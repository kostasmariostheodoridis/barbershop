import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {Database} from './index.js';
export const notificationPayloadSchema=z.object({
 kind:z.enum(['created','rescheduled','cancelled','reminder']),appointmentId:z.uuid(),requestId:z.uuid(),reference:z.string(),
 customerName:z.string(),email:z.email(),serviceName:z.string(),employeeName:z.string(),
 startAt:z.string(),endAt:z.string(),durationMinutes:z.number(),priceCents:z.number(),timezone:z.string(),businessName:z.string(),
 details:z.object({from:z.object({startAt:z.string()}).passthrough().optional()}).passthrough(),
});
export type NotificationPayload=z.infer<typeof notificationPayloadSchema>;
export type NotificationJob={id:string;leaseToken:string;attempts:number;jobType?:string;payload:unknown};
export function createNotificationRepository(database:Database){
 return {
  async claim():Promise<NotificationJob|null>{
   await database.pool.query("UPDATE notification_jobs j SET status='cancelled',lease_token=NULL,lease_until=NULL FROM appointments a WHERE j.appointment_id=a.id AND j.job_type='reminder' AND j.status IN ('pending','processing') AND (a.status<>'confirmed' OR a.version<>j.appointment_version OR a.start_at<=now())");
   const leaseToken=randomUUID();
   const result=await database.pool.query(`WITH candidate AS (
    SELECT j.id FROM notification_jobs j
    WHERE ((j.status='pending' AND j.available_at<=now()) OR (j.status='processing' AND j.lease_until<=now()))
    AND NOT EXISTS (SELECT 1 FROM notification_jobs prior WHERE prior.appointment_id=j.appointment_id AND prior.id<j.id AND prior.job_type='event' AND prior.status IN ('pending','processing'))
    ORDER BY j.id FOR UPDATE OF j SKIP LOCKED LIMIT 1
   ) UPDATE notification_jobs j SET status='processing',attempts=attempts+1,lease_token=$1,lease_until=now()+interval '60 seconds'
   FROM candidate WHERE j.id=candidate.id RETURNING j.id::text,j.payload,j.attempts,j.job_type`,[leaseToken]);
   const row=result.rows[0];return row?{id:row.id,leaseToken,attempts:row.attempts,jobType:row.job_type,payload:row.payload}:null;
  },
  async deliverReminder(job:NotificationJob,send:()=>Promise<void>){
   const client=await database.pool.connect();try{
    await client.query('BEGIN');
    // Appointment lock first, matching booking mutations before their notification trigger.
    // Keep the booking stable through provider acceptance: a move/cancel commits before or after this send.
    await client.query('SELECT a.id FROM appointments a JOIN notification_jobs j ON j.appointment_id=a.id WHERE j.id=$1 FOR SHARE OF a',[job.id]);
    const result=await client.query(`SELECT j.status,j.lease_token,a.status AS appointment_status,
     a.version=j.appointment_version AND a.start_at>clock_timestamp() AND a.start_at=(j.payload->>'startAt')::timestamptz AS valid
     FROM notification_jobs j JOIN appointments a ON a.id=j.appointment_id WHERE j.id=$1 FOR UPDATE OF j`,[job.id]);
    const row=result.rows[0];
    if(!row||row.status!=='processing'||row.lease_token!==job.leaseToken){await client.query('COMMIT');return false;}
    if(row.appointment_status!=='confirmed'||!row.valid){
     await client.query("UPDATE notification_jobs SET status='cancelled',lease_token=NULL,lease_until=NULL WHERE id=$1",[job.id]);await client.query('COMMIT');return false;
    }
    await send();
    await client.query("UPDATE notification_jobs SET status='sent',sent_at=now(),lease_token=NULL,lease_until=NULL,last_error=NULL WHERE id=$1",[job.id]);
    await client.query('COMMIT');return true;
   }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  },
  async sent(job:NotificationJob){await database.pool.query("UPDATE notification_jobs SET status='sent',sent_at=now(),lease_token=NULL,lease_until=NULL,last_error=NULL WHERE id=$1 AND lease_token=$2 AND status='processing'",[job.id,job.leaseToken]);},
  async failed(job:NotificationJob){
   const delay=Math.min(3600,5*2**Math.min(job.attempts-1,10));
   // Never persist provider responses: they may contain recipients or private booking links.
   await database.pool.query("UPDATE notification_jobs SET status=CASE WHEN attempts>=5 THEN 'failed' ELSE 'pending' END,available_at=now()+$3::integer*interval '1 second',lease_token=NULL,lease_until=NULL,last_error='delivery_failed' WHERE id=$1 AND lease_token=$2 AND status='processing'",[job.id,job.leaseToken,delay]);
  },
 };
}
export type NotificationRepository=ReturnType<typeof createNotificationRepository>;
