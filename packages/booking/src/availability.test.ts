import { expect, test } from 'vitest';
import { calculateAvailability, bookingContext, type BookingState } from './index.js';
import { timeChoices, type SchedulePeriod } from '@barbershop/contracts';
const serviceId = '00000000-0000-4000-8000-000000000001';
const a = '00000000-0000-4000-8000-000000000002', b = '00000000-0000-4000-8000-000000000003';
const date = '2026-11-04', now = '2026-11-03T00:00:00Z';
const work: SchedulePeriod[] = Array.from({ length: 7 }, (_, index) => ({ weekday: index + 1, kind: 'work', startMinute: 540, endMinute: 1080 }));
function state(): BookingState {
  return {
    timezone: 'Europe/Athens', policy: { minimumNoticeMinutes: 60, horizonDays: 60, slotStepMinutes: 15, bufferBeforeMinutes: 0, bufferAfterMinutes: 0 },
    services: [{ id: serviceId, name: 'Test service', durationMinutes: 30, priceCents: 1600 }],
    employees: [{ id: a, name: 'A', serviceIds: [serviceId] }],
    schedules: ['business', a].map(target => ({ target, name: target, active: true, configured: true, version: 1, periods: [...work] })), blocks: [], busy: [],
  };
}
const query = { serviceId, date, employeeId: 'any' };
test('entire service fits working hours and adjacent half-open boundaries', () => {
  const slots = calculateAvailability(state(), query, now).slots;
  expect(slots).toHaveLength(35); expect(slots[0].label).toBe('09:00'); expect(slots.at(-1)?.label).toBe('17:30');
  expect(slots[0].startAt).toBe('2026-11-04T07:00:00Z');
});
test('business/employee intersection, split shifts and breaks exclude overlaps', () => {
  const s = state(); s.schedules[1].periods = [
    { weekday: 3, kind: 'work', startMinute: 600, endMinute: 780 },
    { weekday: 3, kind: 'work', startMinute: 840, endMinute: 1020 },
    { weekday: 3, kind: 'break', startMinute: 900, endMinute: 930 },
  ];
  const labels = calculateAvailability(s, query, now).slots.map(slot => slot.label);
  expect(labels[0]).toBe('10:00'); expect(labels.at(-1)).toBe('16:30');
  expect(labels).toContain('12:30'); expect(labels).not.toContain('12:45'); expect(labels).not.toContain('13:00');
  expect(labels).not.toContain('14:45'); expect(labels).not.toContain('15:00'); expect(labels).toContain('15:30');
});
test('employee leave does not block another qualified employee; any merges equal slots', () => {
  const s = state(); s.employees.push({ id: b, name: 'B', serviceIds: [serviceId] });s.schedules.push({ ...s.schedules[1], target: b });
  expect(calculateAvailability(s, query, now).slots[0].employeeIds).toEqual([a,b]);
  s.blocks.push({ target: a, startDate: date, endDate: date, allDay: true, startMinute: null, endMinute: null });
  expect(calculateAvailability(s, query, now).slots[0].employeeIds).toEqual([b]);
  expect(calculateAvailability(s, { ...query, employeeId: a }, now).slots).toEqual([]);
  s.employees[1].serviceIds = [];
  expect(calculateAvailability(s, query, now).slots).toEqual([]);
});
test('whole-shop holidays, inclusive leave ranges and part-day closures apply', () => {
  const s = state();s.blocks.push({ target: 'business', startDate: '2026-11-03', endDate: date, allDay: true, startMinute: null, endMinute: null });
  expect(calculateAvailability(s, query, now).slots).toEqual([]);
  s.blocks = [{ target: a, startDate: date, endDate: date, allDay: false, startMinute: 600, endMinute: 660 }];
  const labels = calculateAvailability(s, query, now).slots.map(slot => slot.label);
  expect(labels).toContain('09:30'); expect(labels).not.toContain('09:45'); expect(labels).not.toContain('10:00');expect(labels).toContain('11:00');
});
test('buffers and occupied intervals reserve complete employee windows', () => {
  const s = state(); s.policy.bufferBeforeMinutes=15; s.policy.bufferAfterMinutes=15;
  s.busy=[{employeeId:a,startAt:'2026-11-04T08:00:00Z',endAt:'2026-11-04T08:30:00Z'}];
  const labels=calculateAvailability(s,query,now).slots.map(slot=>slot.label);
  expect(labels[0]).toBe('09:15');expect(labels.at(-1)).toBe('17:15');
  expect(labels).not.toContain('09:45');expect(labels).not.toContain('10:30');expect(labels).toContain('10:45');
});
test('notice, horizon, missing saved schedules and inactive staff fail closed', () => {
  const s=state(); expect(calculateAvailability(s,query,'2026-11-04T08:07:00Z').slots[0].label).toBe('11:15');
  expect(calculateAvailability(s,{...query,date:'2027-05-01'},now).slots).toEqual([]);
  expect(calculateAvailability(s,{...query,date:'2026-11-02'},now).slots).toEqual([]);
  s.schedules[1].configured=false;expect(calculateAvailability(s,query,now).slots).toEqual([]);
  s.schedules[1].configured=true;s.schedules[1].active=false;expect(calculateAvailability(s,query,now).slots).toEqual([]);
  s.schedules[1].active=true;s.schedules[0].configured=false;expect(calculateAvailability(s,query,now).slots).toEqual([]);
});
test('spring DST gap has no nonexistent local times; duration uses elapsed minutes', () => {
  const s=state();for(const schedule of s.schedules)schedule.periods=[{weekday:7,kind:'work',startMinute:120,endMinute:300}];
  const slots=calculateAvailability(s,{...query,date:'2027-03-28'},'2027-03-01T00:00:00Z').slots;
  expect(slots.length).toBeGreaterThan(0);expect(slots.some(slot=>slot.label.startsWith('03:'))).toBe(false);
  const across=slots.find(slot=>slot.label==='02:45')!;
  expect(Date.parse(across.endAt)-Date.parse(across.startAt)).toBe(30*60000);
  expect(across.endAt).toBe('2027-03-28T01:15:00Z');
});
test('fall DST repeated times have distinct instants and offsets, and breaks cover both', () => {
  const s=state();for(const schedule of s.schedules)schedule.periods=[{weekday:7,kind:'work',startMinute:120,endMinute:300}];
  const q={...query,date:'2026-10-25'}, clock='2026-10-01T00:00:00Z';
  const repeated=calculateAvailability(s,q,clock).slots.filter(slot=>slot.label==='03:00');
  expect(repeated).toHaveLength(2);expect(new Set(repeated.map(slot=>slot.utcOffset))).toEqual(new Set(['+03:00','+02:00']));
  s.schedules[1].periods.push({weekday:7,kind:'break',startMinute:180,endMinute:240});
  expect(calculateAvailability(s,q,clock).slots.some(slot=>slot.label.startsWith('03:'))).toBe(false);
});
test('appointments across midnight require next-day hours and respect next-day closure', () => {
  const s=state();s.services[0].durationMinutes=90;
  for(const schedule of s.schedules)schedule.periods=work.map(p=>({...p,startMinute:0,endMinute:1440}));
  expect(calculateAvailability(s,query,now).slots.some(slot=>slot.label==='23:45')).toBe(true);
  s.blocks.push({target:'business',startDate:'2026-11-05',endDate:'2026-11-05',allDay:true,startMinute:null,endMinute:null});
  expect(calculateAvailability(s,query,now).slots.some(slot=>slot.label==='23:45')).toBe(false);
});
test('timezone is configurable and invalid service IDs are not treated as bookable', () => {
  const s=state();s.timezone='America/New_York';
  expect(calculateAvailability(s,query,now).slots[0].startAt).toBe('2026-11-04T14:00:00Z');
  expect(bookingContext(s,now).timezone).toBe('America/New_York');
  expect(()=>calculateAvailability(s,{...query,serviceId:b},now)).toThrow('Η υπηρεσία δεν είναι διαθέσιμη.');
});
test('time dropdowns preserve existing precise values and enforce end and break limits', () => {
  expect(timeChoices()).not.toContain('24:00');expect(timeChoices({maximum:1440})).not.toContain('24:00');expect(timeChoices()[0]).toBe('07:00');expect(timeChoices().at(-1)).toBe('22:00');expect(timeChoices()).toHaveLength(31);
  expect(timeChoices({current:'09:07'})).toContain('09:07');
  const endings=timeChoices({minimum:541,maximum:600});expect(endings[0]).toBe('09:30');expect(endings.at(-1)).toBe('10:00');
  const breaks=timeChoices({windows:[{start:540,end:599},{start:780,end:809}]});
  expect(breaks).toContain('09:00');expect(breaks).not.toContain('10:00');expect(breaks).not.toContain('12:00');expect(breaks).toContain('13:00');expect(breaks).not.toContain('13:25');
});
