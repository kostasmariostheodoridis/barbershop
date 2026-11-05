import { BookingFailure, digest, iso, confirmation } from './appointment-utils.js';
import { createReschedulingRepository } from './rescheduling.js';
export { BookingFailure } from './appointment-utils.js';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import { calendarDays, type AppointmentCalendarQuery, adminAppointmentSchema, availabilitySchema, type BookingInput, type AvailabilityQuery } from '@barbershop/contracts';
import { calculateAvailability, canonicalInstant, dateForInstant } from '@barbershop/booking';
import { loadBookingState } from './availability.js';
import type { Database } from './index.js';
export function createAppointmentRepository(database:Database,secret:string) {
  if(secret.length<32)throw new Error('A strong installation secret is required');
  const tokenFor=(row:Record<string,unknown>)=>createHmac('sha256',secret).update(`${row.id}:${row.request_id}`).digest('hex');
  const receipt=async(token:string)=>{
    const result=await database.pool.query('SELECT * FROM appointments WHERE management_token_hash=$1',[digest(token)]);
    return result.rows[0]?confirmation(result.rows[0],token):null;
  };
  async function cancel(token:string|undefined,id:string|undefined,actorId?:string) {
    const client=await database.pool.connect();
    try {
      await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(73100422)');
      if(actorId){const actor=await client.query("SELECT id FROM staff_users WHERE id=$1 AND active AND role='owner' FOR SHARE",[actorId]);if(!actor.rowCount)throw new BookingFailure(403,'Απαιτούνται δικαιώματα ιδιοκτήτη.');}
      const found=await client.query(`SELECT * FROM appointments WHERE ${token?'management_token_hash=$1':'id=$1'} FOR UPDATE`,[token?digest(token):id]);
      const row=found.rows[0];if(!row)throw new BookingFailure(404,'Το ραντεβού δεν βρέθηκε.');
      if(row.status!=='cancelled') {
        if(row.status!=='confirmed'||(!actorId&&Date.now()>=Date.parse(iso(row.start_at))-row.cancellation_notice_minutes*60000))throw new BookingFailure(409,'Δεν επιτρέπεται πλέον ακύρωση από τον σύνδεσμο. Επικοινώνησε με το κουρείο.');
        await client.query("UPDATE appointments SET status='cancelled',version=version+1 WHERE id=$1",[row.id]);
        await client.query("INSERT INTO appointment_events(appointment_id,kind,actor_id) VALUES ($1,'cancelled',$2)",[row.id,actorId??null]);row.status='cancelled';row.version=Number(row.version)+1;
      }
      await client.query('COMMIT');return confirmation(row,token??tokenFor(row));
    }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  }
  return {
    ...createReschedulingRepository(database, tokenFor),
    receipt,
    async outcome(id:string,status:'completed'|'no_show',expectedVersion:number,actorId:string){
      const client=await database.pool.connect();try{
        await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(73100422)');
        if(!(await client.query("SELECT id FROM staff_users WHERE id=$1 AND active AND role='owner' FOR SHARE",[actorId])).rowCount)throw new BookingFailure(403,'Απαιτούνται δικαιώματα ιδιοκτήτη.');
        const row=(await client.query('SELECT * FROM appointments WHERE id=$1 FOR UPDATE',[id])).rows[0];
        if(!row)throw new BookingFailure(404,'Το ραντεβού δεν βρέθηκε.');
        if(row.status===status&&row.version===expectedVersion+1){await client.query('COMMIT');return confirmation(row,tokenFor(row));}
        if(row.version!==expectedVersion||row.status==='cancelled')throw new BookingFailure(409,'Το ραντεβού άλλαξε. Ανανέωσε το ημερολόγιο.');
        if(Date.now()<new Date(row.end_at).getTime())throw new BookingFailure(409,'Η έκβαση καταγράφεται μετά την προγραμματισμένη λήξη.');
        const updated=(await client.query('UPDATE appointments SET status=$2,version=version+1 WHERE id=$1 RETURNING *',[id,status])).rows[0];
        await client.query("INSERT INTO appointment_events(appointment_id,kind,actor_id,details) VALUES($1,'outcome',$2,$3::jsonb)",[id,actorId,JSON.stringify({from:row.status,to:status})]);
        await client.query("UPDATE notification_jobs SET status='cancelled',lease_token=NULL,lease_until=NULL WHERE appointment_id=$1 AND job_type='reminder' AND status IN ('pending','processing')",[id]);
        await client.query('COMMIT');return confirmation(updated,tokenFor(updated));
      }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
    },
    cancel:(token:string)=>cancel(token,undefined),
    cancelForOwner:(id:string,actorId:string)=>cancel(undefined,id,actorId),
    async availabilityForOwner(query:AvailabilityQuery) {
      const state=await database.db.transaction(tx=>loadBookingState(tx,query.date),{isolationLevel:'repeatable read',accessMode:'read only'});
      state.policy.minimumNoticeMinutes=0;return availabilitySchema.parse(calculateAvailability(state,query));
    },
    async create(input:BookingInput,actor?:{userId:string;source:'telephone'|'walk_in'}) {
      const client=await database.pool.connect();
      try {
        await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(73100422)');
        if(actor){const owner=await client.query("SELECT id FROM staff_users WHERE id=$1 AND active AND role='owner' FOR SHARE",[actor.userId]);if(!owner.rowCount)throw new BookingFailure(403,'Απαιτούνται δικαιώματα ιδιοκτήτη.');}
        const canonical={...input,startAt:canonicalInstant(input.startAt),source:actor?.source??'online',actorId:actor?.userId??null};
        const fingerprint=digest(JSON.stringify(canonical));
        const previous=await client.query('SELECT * FROM appointments WHERE request_id=$1',[input.requestId]);
        if(previous.rows[0]) {
          if(previous.rows[0].request_hash!==fingerprint)throw new BookingFailure(409,'Η υποβολή έχει ήδη χρησιμοποιηθεί με διαφορετικά στοιχεία.');
          await client.query('COMMIT');return confirmation(previous.rows[0],tokenFor(previous.rows[0]));
        }
        const setting=(await client.query('SELECT timezone,cancellation_notice_minutes FROM business_settings WHERE singleton')).rows[0];
        const date=dateForInstant(input.startAt,setting.timezone);
        if(date.startsWith('0000'))throw new BookingFailure(409,'Η ημερομηνία δεν είναι διαθέσιμη.');
        const state=await loadBookingState(drizzle(client),date);
        if(actor)state.policy.minimumNoticeMinutes=0;
        const available=calculateAvailability(state,{serviceId:input.serviceId,employeeId:input.employeeId,date});
        const currentService=state.services.find(service=>service.id===input.serviceId);
        if(currentService&&(currentService.priceCents!==input.expectedPriceCents||currentService.durationMinutes!==input.expectedDurationMinutes))throw new BookingFailure(409,'Τα στοιχεία της υπηρεσίας άλλαξαν. Ανανέωσε τη σελίδα πριν επιβεβαιώσεις.');
        const slot=available.slots.find(slot=>slot.startAt===canonical.startAt);
        if(!slot)throw new BookingFailure(409,'Η ώρα δεν είναι πλέον διαθέσιμη. Διάλεξε άλλη ώρα.');
        const employee=state.employees.find(employee=>employee.id===slot.employeeIds[0])!;
        const service=state.services.find(service=>service.id===input.serviceId)!;
        const customer=await client.query('INSERT INTO customers(name,telephone,email) VALUES ($1,$2,$3) ON CONFLICT(name,telephone) DO UPDATE SET name=EXCLUDED.name RETURNING id',[input.customerName,input.telephone,input.email||null]);
        const id=randomUUID();const token=tokenFor({id,request_id:input.requestId});
        const result=await client.query(`INSERT INTO appointments(id,reference,request_id,request_hash,management_token_hash,customer_id,employee_id,employee_name,customer_name,telephone,email,service_name,duration_minutes,price_cents,timezone,start_at,end_at,buffer_before_minutes,buffer_after_minutes,occupied_start,occupied_end,cancellation_notice_minutes,source,created_by)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$16::timestamptz-$18::integer*interval '1 minute',$17::timestamptz+$19::integer*interval '1 minute',$20,$21,$22) RETURNING *`,
          [id,`B-${randomBytes(8).toString('hex').toUpperCase()}`,input.requestId,fingerprint,digest(token),customer.rows[0].id,employee.id,employee.name,input.customerName,input.telephone,input.email||null,service.name,service.durationMinutes,service.priceCents,state.timezone,slot.startAt,slot.endAt,state.policy.bufferBeforeMinutes,state.policy.bufferAfterMinutes,setting.cancellation_notice_minutes,canonical.source,canonical.actorId]);
        await client.query('INSERT INTO appointment_services(appointment_id,service_id,service_name,duration_minutes,price_cents) VALUES ($1,$2,$3,$4,$5)',[id,service.id,service.name,service.durationMinutes,service.priceCents]);
        await client.query("INSERT INTO appointment_events(appointment_id,kind,actor_id) VALUES ($1,'created',$2)",[id,canonical.actorId]);
        await client.query('COMMIT');return confirmation(result.rows[0],token);
      }catch(error){await client.query('ROLLBACK');if(error&&typeof error==='object'&&'code'in error&&error.code==='23P01')throw new BookingFailure(409,'Η ώρα μόλις δεσμεύτηκε. Διάλεξε άλλη ώρα.');throw error;}
      finally{client.release();}
    },
    async list(date:string,options:Pick<AppointmentCalendarQuery,'view'|'employeeId'>={view:'day'}) {
      const zone=(await database.pool.query('SELECT timezone FROM business_settings WHERE singleton')).rows[0].timezone;
      const days=calendarDays(date,options.view);if(!days.length)throw new BookingFailure(400,'Μη έγκυρη ημερομηνία.');
      const rows=await database.pool.query(`SELECT * FROM appointments
        WHERE end_at>($1::date::timestamp AT TIME ZONE $3)
        AND start_at<(($2::date+1)::timestamp AT TIME ZONE $3)
        AND ($4::uuid IS NULL OR employee_id=$4::uuid)
        ORDER BY start_at,employee_id,id`,[days[0],days.at(-1),zone,options.employeeId??null]);
      return rows.rows.map(row=>adminAppointmentSchema.parse({...confirmation(row,tokenFor(row)),customerName:row.customer_name,telephone:row.telephone,source:row.source}));
    },
  };
}
export type AppointmentRepository=ReturnType<typeof createAppointmentRepository>;
