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
