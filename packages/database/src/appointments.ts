import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import { bookingConfirmationSchema, adminAppointmentSchema, availabilitySchema, type BookingInput, type AvailabilityQuery } from '@barbershop/contracts';
import { calculateAvailability, canonicalInstant, dateForInstant, dayBounds } from '@barbershop/booking';
import { loadBookingState } from './availability.js';
import type { Database } from './index.js';
export class BookingFailure extends Error { constructor(public statusCode: number, message: string) { super(message); } }
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const iso=(value:unknown)=>canonicalInstant(value instanceof Date?value.toISOString():new Date(String(value)).toISOString());
function confirmation(row:Record<string,unknown>,token:string) {
  return bookingConfirmationSchema.parse({id:row.id,reference:row.reference,serviceName:row.service_name,employeeName:row.employee_name,startAt:iso(row.start_at),endAt:iso(row.end_at),durationMinutes:row.duration_minutes,priceCents:row.price_cents,timezone:row.timezone,status:row.status,managementToken:token,canCancel:row.status==='confirmed'&&Date.now()<Date.parse(iso(row.start_at))-Number(row.cancellation_notice_minutes)*60000});
}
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
        await client.query("UPDATE appointments SET status='cancelled' WHERE id=$1",[row.id]);
        await client.query("INSERT INTO appointment_events(appointment_id,kind,actor_id) VALUES ($1,'cancelled',$2)",[row.id,actorId??null]);row.status='cancelled';
      }
      await client.query('COMMIT');return confirmation(row,token??tokenFor(row));
    }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  }
  return {
    receipt,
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
    async list(date:string) {
      const zone=(await database.pool.query('SELECT timezone FROM business_settings WHERE singleton')).rows[0].timezone;
      const bounds=dayBounds(date,zone);
      const rows=await database.pool.query('SELECT * FROM appointments WHERE end_at > $1 AND start_at < $2 ORDER BY start_at,employee_id',[bounds.startAt,bounds.endAt]);
      return rows.rows.map(row=>adminAppointmentSchema.parse({...confirmation(row,tokenFor(row)),customerName:row.customer_name,telephone:row.telephone,source:row.source}));
    },
  };
}
export type AppointmentRepository=ReturnType<typeof createAppointmentRepository>;
