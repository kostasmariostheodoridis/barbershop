import { Temporal } from '@js-temporal/polyfill';
import { minuteLabel, type Availability, type AvailabilityQuery, type BookingContext, type BookingPolicy, type Catalog, type WeeklySchedule } from '@barbershop/contracts';
const MINUTE = 60_000;
export type AvailabilityBlock = { target: string; startDate: string; endDate: string; allDay: boolean; startMinute: number | null; endMinute: number | null };
export type BusyInterval = { appointmentId?: string; employeeId: string; startAt: string; endAt: string };
export type BookingState = {
  timezone: string; policy: BookingPolicy; services: Catalog['services']; employees: Catalog['employees'];
  schedules: WeeklySchedule[]; blocks: AvailabilityBlock[]; busy: BusyInterval[];
};
export class AvailabilityError extends Error {
  constructor(public statusCode: number, message: string) { super(message); }
}
export function bookingContext(state: BookingState, now = Temporal.Now.instant().toString()): BookingContext {
  const today = Temporal.Instant.from(now).toZonedDateTimeISO(state.timezone).toPlainDate();
  return { timezone: state.timezone, today: today.toString(), lastDate: today.add({ days: state.policy.horizonDays }).toString(), policy: state.policy, services: state.services, employees: state.employees };
}
export function calculateAvailability(state: BookingState, query: AvailabilityQuery, now = Temporal.Now.instant().toString()): Availability {
  const service = state.services.find(service => service.id === query.serviceId);
  if (!service) throw new AvailabilityError(404, 'Η υπηρεσία δεν είναι διαθέσιμη.');
  const result: Availability = { date: query.date, timezone: state.timezone, durationMinutes: service.durationMinutes, slots: [] };
  const context = bookingContext(state, now);
  if (query.date < context.today || query.date > context.lastDate) return result;
  const business = state.schedules.find(schedule => schedule.target === 'business');
  if (!business?.configured) return result;
  const eligible = state.employees.filter(employee => employee.serviceIds.includes(query.serviceId) && (query.employeeId === 'any' || query.employeeId === employee.id));
  if (!eligible.length) return result;
  const date = Temporal.PlainDate.from(query.date);
  const dayStart = date.toZonedDateTime(state.timezone).epochMilliseconds;
  const dayEnd = date.add({ days: 1 }).toZonedDateTime(state.timezone).epochMilliseconds;
  const before = state.policy.bufferBeforeMinutes, after = state.policy.bufferAfterMinutes;
  const duration = service.durationMinutes;
  const timelineStart = dayStart - before * MINUTE;
  const timelineEnd = dayEnd + (duration + after) * MINUTE;
  // Enumerate real minutes, not wall-clock labels. DST gaps never appear and repeated
  // minutes remain distinct instants, with their UTC offset retained for display.
  const facts: { epoch: number; date: string; weekday: number; minute: number; offset: string }[] = [];
  for (let epoch = timelineStart; epoch < timelineEnd; epoch += MINUTE) {
    const local = Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(state.timezone);
    facts.push({ epoch, date: local.toPlainDate().toString(), weekday: local.dayOfWeek, minute: local.hour * 60 + local.minute, offset: local.offset });
  }
  const open = (schedule: WeeklySchedule, fact: typeof facts[number]) =>
    schedule.periods.some(p => p.weekday === fact.weekday && p.kind === 'work' && fact.minute >= p.startMinute && fact.minute < p.endMinute) &&
    !schedule.periods.some(p => p.weekday === fact.weekday && p.kind === 'break' && fact.minute >= p.startMinute && fact.minute < p.endMinute);
  const businessOpen = facts.map(fact => open(business, fact));
  const cutoff = Temporal.Instant.from(now).epochMilliseconds + state.policy.minimumNoticeMinutes * MINUTE;
  const grouped = new Map<string, Availability['slots'][number]>();
  for (const employee of eligible) {
    const schedule = state.schedules.find(schedule => schedule.target === employee.id);
    if (!schedule?.active || !schedule.configured) continue;
    const blocks = state.blocks.filter(block => block.target === 'business' || block.target === employee.id);
    const busy = state.busy.filter(busy => busy.employeeId === employee.id).map(busy => ({ start: Temporal.Instant.from(busy.startAt).epochMilliseconds, end: Temporal.Instant.from(busy.endAt).epochMilliseconds }));
    const unavailable = [0];
    for (const [index, fact] of facts.entries()) {
      const blocked = !businessOpen[index] || !open(schedule, fact) ||
        blocks.some(block => fact.date >= block.startDate && fact.date <= block.endDate && (block.allDay || (block.startMinute !== null && block.endMinute !== null && fact.minute >= block.startMinute && fact.minute < block.endMinute))) ||
        busy.some(busy => fact.epoch < busy.end && fact.epoch + MINUTE > busy.start);
      unavailable.push(unavailable[index] + Number(blocked));
    }
    for (let index = before; index < facts.length; index++) {
      const fact = facts[index]; if (fact.epoch >= dayEnd) break;
      if (fact.epoch < cutoff || fact.date !== query.date || fact.minute % state.policy.slotStepMinutes !== 0) continue;
      const first = index - before, last = index + duration + after;
      if (last > facts.length || unavailable[last] !== unavailable[first]) continue;
      const startAt = Temporal.Instant.fromEpochMilliseconds(fact.epoch).toString();
      const endAt = Temporal.Instant.fromEpochMilliseconds(fact.epoch + duration * MINUTE).toString();
      const slot = grouped.get(startAt);
      if (slot) slot.employeeIds.push(employee.id);
      else grouped.set(startAt, { startAt, endAt, label: minuteLabel(fact.minute), utcOffset: fact.offset, employeeIds: [employee.id] });
    }
  }
  result.slots = [...grouped.values()].sort((a,b) => a.startAt.localeCompare(b.startAt));
  return result;
}

export function dateForInstant(instant: string, timezone: string): string { return Temporal.Instant.from(instant).toZonedDateTimeISO(timezone).toPlainDate().toString(); }
export function canonicalInstant(instant: string): string { return Temporal.Instant.from(instant).toString(); }
export function dayBounds(date: string, timezone: string): { startAt: string; endAt: string } {
  const day=Temporal.PlainDate.from(date);return {startAt:day.toZonedDateTime(timezone).toInstant().toString(),endAt:day.add({days:1}).toZonedDateTime(timezone).toInstant().toString()};
}
