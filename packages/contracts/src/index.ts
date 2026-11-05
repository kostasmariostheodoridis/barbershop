import { z } from 'zod';
export const serviceSchema = z.object({
  id: z.uuid(), name: z.string().min(1), durationMinutes: z.number().int().positive(),
  priceCents: z.number().int().nonnegative(),
});
export const employeeSchema = z.object({ id: z.uuid(), name: z.string().min(1), serviceIds: z.array(z.uuid()) });
export const catalogSchema = z.object({
  business: z.object({ name: z.string().min(1), timezone: z.string(), currency: z.literal('EUR'), isDemo: z.boolean() }),
  services: z.array(serviceSchema), employees: z.array(employeeSchema),
});
export type Catalog = z.infer<typeof catalogSchema>;

export const sessionUserSchema = z.object({ id: z.uuid(), username: z.string(), role: z.enum(['owner', 'employee']) });
export type SessionUser = z.infer<typeof sessionUserSchema>;
export const loginSchema = z.object({ username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,64}$/), password: z.string().min(1).max(256) });

export const serviceInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  durationMinutes: z.number().int().min(1).max(1440),
  priceCents: z.number().int().min(0).max(100000000),
  active: z.boolean(),
}).strict();
export const serviceUpdateSchema = serviceInputSchema.extend({ version: z.number().int().positive() });
export const adminServiceSchema = serviceSchema.extend({ active: z.boolean(), version: z.number().int().positive() });
export const serviceIdSchema = z.uuid();
export type ServiceInput = z.infer<typeof serviceInputSchema>;
export type AdminService = z.infer<typeof adminServiceSchema>;

export const employeeInputSchema = z.object({
  name: z.string().trim().min(1).max(120), active: z.boolean(),
  serviceIds: z.array(z.uuid()).max(100).refine(ids => new Set(ids).size === ids.length, 'Duplicate services'),
}).strict();
export const employeeUpdateSchema = employeeInputSchema.extend({ version: z.number().int().positive() });
export const adminEmployeeSchema = employeeSchema.extend({ active: z.boolean(), version: z.number().int().positive() });
export type EmployeeInput = z.infer<typeof employeeInputSchema>;
export type AdminEmployee = z.infer<typeof adminEmployeeSchema>;

export const schedulePeriodSchema = z.object({
  weekday: z.number().int().min(1).max(7), kind: z.enum(['work', 'break']),
  startMinute: z.number().int().min(0).max(1439), endMinute: z.number().int().min(1).max(1440),
}).strict();
export const weeklyPeriodsSchema = z.array(schedulePeriodSchema).max(56).superRefine((periods, context) => {
  for (let index = 0; index < periods.length; index++) {
    const period = periods[index];
    if (period.endMinute <= period.startMinute) context.addIssue({ code: 'custom', message: 'Η λήξη πρέπει να είναι μετά την έναρξη.', path: [index] });
    if (periods.some((other, j) => j < index && other.weekday === period.weekday && other.kind === period.kind && period.startMinute < other.endMinute && other.startMinute < period.endMinute)) context.addIssue({ code: 'custom', message: 'Υπάρχουν επικαλυπτόμενες ώρες στην ίδια ημέρα.', path: [index] });
    if (period.kind === 'break' && !periods.some(work => work.kind === 'work' && work.weekday === period.weekday && work.startMinute <= period.startMinute && work.endMinute >= period.endMinute)) context.addIssue({ code: 'custom', message: 'Κάθε διάλειμμα πρέπει να βρίσκεται μέσα σε μία βάρδια.', path: [index] });
  }
});
export const scheduleTargetSchema = z.union([z.literal('business'), z.uuid()]);
export const scheduleInputSchema = z.object({ version: z.number().int().positive(), periods: weeklyPeriodsSchema }).strict();
export const weeklyScheduleSchema = z.object({ target: scheduleTargetSchema, name: z.string(), active: z.boolean(), configured: z.boolean().default(false), version: z.number().int().positive(), periods: weeklyPeriodsSchema });
export const schedulesSchema = z.object({ timezone: z.string(), schedules: z.array(weeklyScheduleSchema) });
export type SchedulePeriod = z.infer<typeof schedulePeriodSchema>;
export type ScheduleInput = z.infer<typeof scheduleInputSchema>;
export type WeeklySchedule = z.infer<typeof weeklyScheduleSchema>;

const localDateSchema = z.iso.date().refine(value => !value.startsWith('0000-'), 'Invalid year');
const exceptionFields = z.object({
  target: scheduleTargetSchema, kind: z.enum(['holiday', 'leave', 'closure']),
  startDate: localDateSchema, endDate: localDateSchema,
  allDay: z.boolean(), startMinute: z.number().int().min(0).max(1439).nullable(), endMinute: z.number().int().min(1).max(1440).nullable(),
  reason: z.string().trim().max(200), active: z.boolean(),
}).strict();
function validException(input: z.infer<typeof exceptionFields>, context: z.RefinementCtx) {
  if (input.endDate < input.startDate) context.addIssue({ code: 'custom', message: 'Η λήξη πρέπει να είναι μετά την έναρξη.' });
  if (input.kind === 'leave' && input.target === 'business') context.addIssue({ code: 'custom', message: 'Η άδεια αφορά συγκεκριμένο εργαζόμενο.' });
  if (input.kind === 'holiday' && input.target !== 'business') context.addIssue({ code: 'custom', message: 'Η αργία αφορά το κουρείο.' });
  if (input.allDay && (input.startMinute !== null || input.endMinute !== null)) context.addIssue({ code: 'custom', message: 'Η ολοήμερη εξαίρεση δεν έχει ώρες.' });
  if (!input.allDay && (input.startDate !== input.endDate || input.startMinute === null || input.endMinute === null || input.endMinute <= input.startMinute)) context.addIssue({ code: 'custom', message: 'Οι συγκεκριμένες ώρες αφορούν μία ημέρα και η λήξη είναι μετά την έναρξη.' });
}
export const exceptionInputSchema = exceptionFields.superRefine(validException);
export const exceptionUpdateSchema = exceptionFields.extend({ version: z.number().int().positive() }).superRefine(validException);
export const calendarExceptionSchema = exceptionFields.extend({ id: z.uuid(), version: z.number().int().positive(), targetName: z.string() }).superRefine(validException);
export type ExceptionInput = z.infer<typeof exceptionInputSchema>;
export type CalendarException = z.infer<typeof calendarExceptionSchema>;

export function minuteLabel(value: number): string { return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`; }
export function parseMinute(value: string): number {
  return value === '24:00' ? 1440 : /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : -1;
}
export function timeChoices({ minimum = 420, maximum = 1320, current = '', windows }: { minimum?: number; maximum?: number; current?: string; windows?: { start: number; end: number }[] } = {}): string[] {
  minimum = Math.max(420, minimum); maximum = Math.min(1320, maximum);
  const values = new Set(Array.from({ length: 49 }, (_, index) => index * 30));
  const existing = parseMinute(current); if (existing >= 0) values.add(existing);
  for (const window of windows ?? []) values.add(window.start);
  return [...values].filter(value => value >= minimum && value <= maximum && (!windows || windows.some(window => value >= window.start && value <= window.end))).sort((a,b) => a-b).map(minuteLabel);
}

export const bookingPolicySchema = z.object({
  minimumNoticeMinutes: z.number().int().min(0).max(10080), horizonDays: z.number().int().min(1).max(365),
  slotStepMinutes: z.number().int().min(1).max(60).refine(step => 60 % step === 0),
  bufferBeforeMinutes: z.number().int().min(0).max(240), bufferAfterMinutes: z.number().int().min(0).max(240), cancellationNoticeMinutes: z.number().int().min(0).max(10080).optional(),
});
export const availabilityQuerySchema = z.object({ serviceId: z.uuid(), date: localDateSchema, employeeId: z.union([z.literal('any'), z.uuid()]).default('any') }).strict();
export const availableSlotSchema = z.object({ startAt: z.iso.datetime(), endAt: z.iso.datetime(), label: z.string(), utcOffset: z.string(), employeeIds: z.array(z.uuid()).min(1) });
export const availabilitySchema = z.object({ date: localDateSchema, timezone: z.string(), durationMinutes: z.number().int().positive(), slots: z.array(availableSlotSchema) });
export const bookingContextSchema = z.object({ timezone: z.string(), today: localDateSchema, lastDate: localDateSchema, policy: bookingPolicySchema, services: z.array(serviceSchema), employees: z.array(employeeSchema) });
export type BookingPolicy = z.infer<typeof bookingPolicySchema>;
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;
export type Availability = z.infer<typeof availabilitySchema>;
export type BookingContext = z.infer<typeof bookingContextSchema>;

export const bookingInputSchema = z.object({
  requestId: z.uuid(), serviceId: z.uuid(), employeeId: z.union([z.literal('any'), z.uuid()]), startAt: z.iso.datetime({ offset: true }),
  expectedPriceCents: z.number().int().nonnegative(), expectedDurationMinutes: z.number().int().positive(),
  customerName: z.string().trim().min(2).max(120),
  telephone: z.string().trim().regex(/^\+?[0-9 ()-]{7,30}$/).transform(value => (value.startsWith('+') ? '+' : '') + value.replace(/\D/g,'' )).refine(value => value.replace('+','').length >= 7 && value.replace('+','').length <= 15),
  email: z.union([z.email().max(254), z.literal('')]).default(''),
}).strict();
export const manualBookingInputSchema = bookingInputSchema.extend({ source: z.enum(['telephone', 'walk_in']) });
export const appointmentStatusSchema = z.enum(['confirmed','cancelled','completed','no_show']);
export const bookingConfirmationSchema = z.object({
  id: z.uuid(), employeeId: z.uuid(), version: z.number().int().positive().default(1), reference: z.string(), serviceName: z.string(), employeeName: z.string(), startAt: z.iso.datetime(), endAt: z.iso.datetime(),
  durationMinutes: z.number().int().positive(), priceCents: z.number().int().nonnegative(), timezone: z.string(), status: appointmentStatusSchema,
  managementToken: z.string().regex(/^[a-f0-9]{64}$/), canCancel: z.boolean(), canReschedule: z.boolean(),
});
export const adminAppointmentSchema = bookingConfirmationSchema.omit({ managementToken: true, canCancel: true, canReschedule: true }).extend({ customerName: z.string(), telephone: z.string(), source: z.enum(['online','telephone','walk_in']) });
export type BookingInput = z.infer<typeof bookingInputSchema>;
export type BookingConfirmation = z.infer<typeof bookingConfirmationSchema>;
export type AdminAppointment = z.infer<typeof adminAppointmentSchema>;

export const appointmentCalendarQuerySchema = z.object({ date: localDateSchema,view:z.enum(['day','week','month']).default('day'),employeeId:z.uuid().optional() }).strict();

export const appointmentDayQuerySchema=appointmentCalendarQuerySchema;

export const rescheduleQuerySchema = z.object({ date: localDateSchema, employeeId: z.union([z.literal('any'),z.uuid()]) }).strict();
export const rescheduleInputSchema = z.object({ requestId:z.uuid(), expectedVersion:z.number().int().positive(), employeeId:z.union([z.literal('any'),z.uuid()]), startAt:z.iso.datetime({offset:true}) }).strict();
export const rescheduleOptionsSchema = z.object({ booking:bookingConfirmationSchema, today:localDateSchema, lastDate:localDateSchema, employees:z.array(employeeSchema), availability:availabilitySchema });
export type RescheduleQuery = z.infer<typeof rescheduleQuerySchema>;
export type RescheduleInput = z.infer<typeof rescheduleInputSchema>;
export type RescheduleOptions = z.infer<typeof rescheduleOptionsSchema>;

// Date-only arithmetic deliberately uses UTC, independently of browser timezone or DST.
export function shiftCalendarDate(date:string,days:number):string|null{
 if(!localDateSchema.safeParse(date).success)return null;
 const value=new Date(`${date}T12:00:00Z`);value.setUTCDate(value.getUTCDate()+days);
 const result=value.toISOString().slice(0,10);return localDateSchema.safeParse(result).success?result:null;
}
export function calendarDays(date:string,view:'day'|'week'|'month'='day'):string[]{
 if(!localDateSchema.safeParse(date).success)return [];
 if(view==='day')return [date];
 if(view==='month'){const first=date.slice(0,7)+'-01';return Array.from({length:31},(_,i)=>shiftCalendarDate(first,i)).filter((day):day is string=>day!==null&&day.slice(0,7)===date.slice(0,7));}
 const weekday=new Date(`${date}T12:00:00Z`).getUTCDay();
 const monday=shiftCalendarDate(date,-((weekday+6)%7));if(!monday)return [];
 return Array.from({length:7},(_,index)=>shiftCalendarDate(monday,index)).filter((day):day is string=>day!==null);
}
export type AppointmentCalendarQuery=z.infer<typeof appointmentCalendarQuerySchema>;
export const appointmentCalendarSchema=z.object({appointments:z.array(adminAppointmentSchema),employees:z.array(adminEmployeeSchema)});

export function shiftCalendarMonth(date:string,offset:number):string|null{
 if(!localDateSchema.safeParse(date).success)return null;
 const value=new Date(`${date.slice(0,7)}-01T12:00:00Z`);value.setUTCMonth(value.getUTCMonth()+offset);const first=value.toISOString().slice(0,10);if(!localDateSchema.safeParse(first).success)return null;const days=calendarDays(first,'month');return days[Math.min(Number(date.slice(8)),days.length)-1];
}

export const appointmentOutcomeSchema=z.object({status:z.enum(['completed','no_show']),expectedVersion:z.number().int().positive()}).strict();

export const customerUpdateSchema=z.object({name:bookingInputSchema.shape.customerName,telephone:bookingInputSchema.shape.telephone,email:bookingInputSchema.shape.email,version:z.number().int().positive()}).strict();
export type CustomerUpdate=z.infer<typeof customerUpdateSchema>;
