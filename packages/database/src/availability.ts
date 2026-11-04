import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { serviceSchema, employeeSchema, weeklyScheduleSchema, bookingPolicySchema, availabilitySchema, bookingContextSchema, type AvailabilityQuery } from '@barbershop/contracts';
import { bookingContext, calculateAvailability, type BookingState } from '@barbershop/booking';
import type { Database } from './index.js';
const blockSchema = z.object({ target: z.string(), startDate: z.string(), endDate: z.string(), allDay: z.boolean(), startMinute: z.number().nullable(), endMinute: z.number().nullable() });
export async function loadBookingState(tx: Pick<Database['db'], 'execute'>, date?: string): Promise<BookingState> {
      const business = await tx.execute(sql`SELECT timezone, cancellation_notice_minutes AS "cancellationNoticeMinutes", booking_notice_minutes AS "minimumNoticeMinutes", booking_horizon_days AS "horizonDays", slot_step_minutes AS "slotStepMinutes", buffer_before_minutes AS "bufferBeforeMinutes", buffer_after_minutes AS "bufferAfterMinutes" FROM business_settings WHERE singleton`);
      const services = await tx.execute(sql`SELECT id,name,duration_minutes AS "durationMinutes",price_cents AS "priceCents" FROM services WHERE active ORDER BY display_order,id`);
      const employees = await tx.execute(sql`SELECT e.id,e.name,COALESCE(array_agg(es.service_id ORDER BY es.service_id) FILTER (WHERE s.active),ARRAY[]::uuid[]) AS "serviceIds" FROM employees e LEFT JOIN employee_services es ON es.employee_id=e.id LEFT JOIN services s ON s.id=es.service_id WHERE e.active GROUP BY e.id ORDER BY e.display_order,e.id`);
      const schedules = await tx.execute(sql`SELECT COALESCE(e.id::text,'business') AS target,COALESCE(e.name,'Κουρείο') AS name,COALESCE(e.active,true) AS active,w.version,w.configured,
        COALESCE(jsonb_agg(jsonb_build_object('weekday',p.weekday,'kind',p.kind,'startMinute',p.start_minute,'endMinute',p.end_minute) ORDER BY p.weekday,p.start_minute) FILTER (WHERE p.id IS NOT NULL),'[]'::jsonb) AS periods
        FROM weekly_schedules w LEFT JOIN employees e ON e.id=w.employee_id LEFT JOIN weekly_schedule_periods p ON p.schedule_id=w.id GROUP BY w.id,e.id`);
      // Occupied windows can extend into adjacent dates because of duration and buffers.
      const blocks = date ? await tx.execute(sql`SELECT COALESCE(employee_id::text,'business') AS target,start_date::text AS "startDate",end_date::text AS "endDate",all_day AS "allDay",start_minute AS "startMinute",end_minute AS "endMinute" FROM calendar_exceptions WHERE active AND start_date <= ${date}::date + 2 AND end_date >= ${date}::date - 1`) : { rows: [] };
      const occupied = date ? await tx.execute(sql`SELECT id AS "appointmentId", employee_id AS "employeeId", occupied_start AS "startAt", occupied_end AS "endAt" FROM appointments WHERE status <> 'cancelled' AND occupied_start < ((${date}::date+4)::timestamp AT TIME ZONE 'UTC') AND occupied_end > ((${date}::date-2)::timestamp AT TIME ZONE 'UTC')`) : { rows: [] };
      const setting = business.rows[0];
      if (!setting || typeof setting.timezone !== 'string') throw new Error('Missing business configuration');
      return { timezone: setting.timezone, policy: bookingPolicySchema.parse(setting), services: serviceSchema.array().parse(services.rows), employees: employeeSchema.array().parse(employees.rows), schedules: weeklyScheduleSchema.array().parse(schedules.rows), blocks: blockSchema.array().parse(blocks.rows), busy: occupied.rows.map(row => ({ appointmentId: String(row.appointmentId), employeeId: String(row.employeeId), startAt: z.coerce.date().parse(row.startAt).toISOString(), endAt: z.coerce.date().parse(row.endAt).toISOString() })) };
}
export function createAvailabilityRepository({ db }: Pick<Database, 'db'>) {
  const readState = (date?: string) => db.transaction(tx => loadBookingState(tx, date), { isolationLevel: 'repeatable read', accessMode: 'read only' });
  return {
    async context() { return bookingContextSchema.parse(bookingContext(await readState())); },
    async availability(query: AvailabilityQuery) { return availabilitySchema.parse(calculateAvailability(await readState(query.date), query)); },
  };
}
export type AvailabilityRepository = ReturnType<typeof createAvailabilityRepository>;
