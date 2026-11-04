import type pg from 'pg';
import {drizzle} from 'drizzle-orm/node-postgres';
import {bookingContext,calculateAvailability,canonicalInstant,dateForInstant} from '@barbershop/booking';
import {rescheduleOptionsSchema,type RescheduleQuery,type RescheduleInput} from '@barbershop/contracts';
import {BookingFailure,digest,iso,confirmation} from './appointment-utils.js';
import {loadBookingState} from './availability.js';
import type {Database} from './index.js';
type Access={token?:string;id?:string;actorId?:string};
export function createReschedulingRepository(database:Database,tokenFor:(row:Record<string,unknown>)=>string){
 async function authorized(client:pg.PoolClient,access:Access,write:boolean){
  if(access.actorId){const actor=await client.query(`SELECT id FROM staff_users WHERE id=$1 AND active AND role='owner' ${write?'FOR SHARE':''}`,[access.actorId]);if(!actor.rowCount)throw new BookingFailure(403,'Απαιτούνται δικαιώματα ιδιοκτήτη.');}
  const result=await client.query(`SELECT * FROM appointments WHERE ${access.token?'management_token_hash=$1':'id=$1'} ${write?'FOR UPDATE':''}`,[access.token?digest(access.token):access.id]);
  if(!result.rows[0])throw new BookingFailure(404,'Το ραντεβού δεν βρέθηκε.');return result.rows[0];
 }
 function permitted(row:Record<string,unknown>,owner:boolean){
  if(row.status!=='confirmed')throw new BookingFailure(409,'Μόνο επιβεβαιωμένο ραντεβού μπορεί να αλλάξει.');
  if(!owner&&Date.now()>=Date.parse(iso(row.start_at))-Number(row.cancellation_notice_minutes)*60000)throw new BookingFailure(409,'Δεν επιτρέπεται πλέον αλλαγή από τον σύνδεσμο. Επικοινώνησε με το κουρείο.');
 }
 async function prepare(client:pg.PoolClient,row:Record<string,unknown>,query:RescheduleQuery,owner:boolean){
  const booked=await client.query('SELECT service_id FROM appointment_services WHERE appointment_id=$1',[row.id]);
  if(booked.rows.length!==1)throw new BookingFailure(409,'Η αλλαγή αυτού του ραντεβού χρειάζεται επικοινωνία με το κουρείο.');
  const serviceId=booked.rows[0].service_id as string;
  const state=await loadBookingState(drizzle(client),query.date);
  if(!state.services.some(service=>service.id===serviceId))throw new BookingFailure(409,'Η υπηρεσία δεν προσφέρεται πλέον. Επικοινώνησε με το κουρείο.');
  state.services=state.services.map(service=>service.id===serviceId?{...service,name:String(row.service_name),durationMinutes:Number(row.duration_minutes),priceCents:Number(row.price_cents)}:service);
  state.busy=state.busy.filter(interval=>interval.appointmentId!==row.id);
  if(owner)state.policy.minimumNoticeMinutes=0;
  return {state,serviceId,context:bookingContext(state),availability:calculateAvailability(state,{serviceId,employeeId:query.employeeId,date:query.date})};
 }
 async function options(access:Access,query:RescheduleQuery){
  const client=await database.pool.connect();try{
   await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const row=await authorized(client,access,false);permitted(row,Boolean(access.actorId));
   const prepared=await prepare(client,row,query,Boolean(access.actorId));
   await client.query('COMMIT');return rescheduleOptionsSchema.parse({booking:confirmation(row,access.token??tokenFor(row)),today:prepared.context.today,lastDate:prepared.context.lastDate,employees:prepared.state.employees.filter(employee=>employee.serviceIds.includes(prepared.serviceId)),availability:prepared.availability});
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 async function move(access:Access,input:RescheduleInput){
  const client=await database.pool.connect();try{
   await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(73100422)');const row=await authorized(client,access,true);
   const canonical=canonicalInstant(input.startAt);const hash=digest(JSON.stringify({...input,startAt:canonical,appointmentId:row.id,actorId:access.actorId??null}));
   const previous=(await client.query('SELECT appointment_id,request_hash FROM appointment_mutations WHERE request_id=$1',[input.requestId])).rows[0];
   if(previous){if(previous.appointment_id!==row.id||previous.request_hash!==hash)throw new BookingFailure(409,'Η υποβολή έχει ήδη χρησιμοποιηθεί με διαφορετικά στοιχεία.');await client.query('COMMIT');return confirmation(row,access.token??tokenFor(row));}
   permitted(row,Boolean(access.actorId));
   if(Number(row.version)!==input.expectedVersion)throw new BookingFailure(409,'Το ραντεβού άλλαξε σε άλλη σελίδα. Φόρτωσε τη νεότερη έκδοση.');
   const zone=(await client.query('SELECT timezone FROM business_settings WHERE singleton')).rows[0].timezone;const date=dateForInstant(canonical,zone);
   if(date.startsWith('0000'))throw new BookingFailure(409,'Η ημερομηνία δεν είναι διαθέσιμη.');
   const prepared=await prepare(client,row,{date,employeeId:input.employeeId},Boolean(access.actorId));
   const slot=prepared.availability.slots.find(slot=>slot.startAt===canonical);if(!slot)throw new BookingFailure(409,'Η νέα ώρα δεν είναι πλέον διαθέσιμη. Το αρχικό ραντεβού διατηρήθηκε.');
   const employee=prepared.state.employees.find(employee=>employee.id===slot.employeeIds[0])!;
   const before=prepared.state.policy.bufferBeforeMinutes,after=prepared.state.policy.bufferAfterMinutes;
   const updated=(await client.query(`UPDATE appointments SET employee_id=$2,employee_name=$3,start_at=$4,end_at=$5,timezone=$6,buffer_before_minutes=$7,buffer_after_minutes=$8,occupied_start=$4::timestamptz-$7::integer*interval '1 minute',occupied_end=$5::timestamptz+$8::integer*interval '1 minute',version=version+1 WHERE id=$1 AND version=$9 RETURNING *`,[row.id,employee.id,employee.name,slot.startAt,slot.endAt,prepared.state.timezone,before,after,input.expectedVersion])).rows[0];
   if(!updated)throw new BookingFailure(409,'Το ραντεβού άλλαξε. Το αρχικό ραντεβού διατηρήθηκε.');
   await client.query('INSERT INTO appointment_mutations(request_id,appointment_id,request_hash,result_version,actor_id) VALUES($1,$2,$3,$4,$5)',[input.requestId,row.id,hash,updated.version,access.actorId??null]);
   await client.query("INSERT INTO appointment_events(appointment_id,kind,actor_id,details) VALUES($1,'rescheduled',$2,$3::jsonb)",[row.id,access.actorId??null,JSON.stringify({from:{startAt:iso(row.start_at),endAt:iso(row.end_at),employeeId:row.employee_id},to:{startAt:slot.startAt,endAt:slot.endAt,employeeId:employee.id}})]);
   await client.query('COMMIT');return confirmation(updated,access.token??tokenFor(updated));
  }catch(error){await client.query('ROLLBACK');if(error&&typeof error==='object'&&'code'in error&&error.code==='23P01')throw new BookingFailure(409,'Η νέα ώρα δεσμεύτηκε. Το αρχικό ραντεβού διατηρήθηκε.');throw error;}finally{client.release();}
 }
 return {
  rescheduleOptions:(token:string,query:RescheduleQuery)=>options({token},query),
  rescheduleOptionsForOwner:(id:string,query:RescheduleQuery,actorId:string)=>options({id,actorId},query),
  reschedule:(token:string,input:RescheduleInput)=>move({token},input),
  rescheduleForOwner:(id:string,input:RescheduleInput,actorId:string)=>move({id,actorId},input),
 };
}
