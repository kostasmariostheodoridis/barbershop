import { createHash } from 'node:crypto';
import { bookingConfirmationSchema } from '@barbershop/contracts';
import { canonicalInstant } from '@barbershop/booking';
export class BookingFailure extends Error { constructor(public statusCode: number, message: string) { super(message); } }
export const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
export const iso=(value:unknown)=>canonicalInstant(value instanceof Date?value.toISOString():new Date(String(value)).toISOString());
export function confirmation(row:Record<string,unknown>,token:string) {
  return bookingConfirmationSchema.parse({id:row.id,employeeId:row.employee_id,version:row.version??1,reference:row.reference,serviceName:row.service_name,employeeName:row.employee_name,startAt:iso(row.start_at),endAt:iso(row.end_at),durationMinutes:row.duration_minutes,priceCents:row.price_cents,timezone:row.timezone,status:row.status,managementToken:token,canCancel:row.status==='confirmed'&&Date.now()<Date.parse(iso(row.start_at))-Number(row.cancellation_notice_minutes)*60000,canReschedule:row.status==='confirmed'&&Date.now()<Date.parse(iso(row.start_at))-Number(row.cancellation_notice_minutes)*60000});
}
