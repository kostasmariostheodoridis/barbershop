import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {Database} from './index.js';
export const notificationPayloadSchema=z.object({
 kind:z.enum(['created','rescheduled','cancelled']),appointmentId:z.uuid(),requestId:z.uuid(),reference:z.string(),
 customerName:z.string(),email:z.email(),serviceName:z.string(),employeeName:z.string(),
 startAt:z.string(),endAt:z.string(),durationMinutes:z.number(),priceCents:z.number(),timezone:z.string(),businessName:z.string(),
 details:z.object({from:z.object({startAt:z.string()}).passthrough().optional()}).passthrough(),
});
export type NotificationPayload=z.infer<typeof notificationPayloadSchema>;
export type NotificationJob={id:string;leaseToken:string;attempts:number;payload:unknown};
export function createNotificationRepository(database:Database){
 return {
  async claim():Promise<NotificationJob|null>{
   const leaseToken=randomUUID();
   const result=await database.pool.query(`WITH candidate AS (
    SELECT j.id FROM notification_jobs j
    WHERE ((j.status='pending' AND j.available_at<=now()) OR (j.status='processing' AND j.lease_until<=now()))
    AND NOT EXISTS (SELECT 1 FROM notification_jobs prior WHERE prior.appointment_id=j.appointment_id AND prior.id<j.id AND prior.status IN ('pending','processing'))
    ORDER BY j.id FOR UPDATE OF j SKIP LOCKED LIMIT 1
   ) UPDATE notification_jobs j SET status='processing',attempts=attempts+1,lease_token=$1,lease_until=now()+interval '60 seconds'
   FROM candidate WHERE j.id=candidate.id RETURNING j.id::text,j.payload,j.attempts`,[leaseToken]);
   const row=result.rows[0];return row?{id:row.id,leaseToken,attempts:row.attempts,payload:row.payload}:null;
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
