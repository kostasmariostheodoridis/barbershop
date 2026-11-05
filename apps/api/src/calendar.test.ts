import {expect,test} from 'vitest';
import {calendarDays,shiftCalendarDate,appointmentCalendarQuerySchema} from '@barbershop/contracts';
test('calendar weeks use Monday through Sunday for every selected weekday',()=>{
 const week=['2026-11-02','2026-11-03','2026-11-04','2026-11-05','2026-11-06','2026-11-07','2026-11-08'];for(const day of week)expect(calendarDays(day,'week')).toEqual(week);expect(calendarDays(week[3])).toEqual([week[3]]);
});
test('date-only navigation crosses month/year boundaries and leap days',()=>{
 expect(calendarDays('2027-01-01','week')).toEqual(['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
 expect(shiftCalendarDate('2028-02-28',1)).toBe('2028-02-29');expect(shiftCalendarDate('2028-02-29',1)).toBe('2028-03-01');expect(shiftCalendarDate('2026-12-31',1)).toBe('2027-01-01');
});
test('invalid and out-of-range dates cannot produce malformed navigation',()=>{
 expect(calendarDays('2026-02-30','week')).toEqual([]);expect(shiftCalendarDate('0001-01-01',-1)).toBe(null);expect(shiftCalendarDate('9999-12-31',1)).toBe(null);expect(appointmentCalendarQuerySchema.safeParse({date:'0000-01-01'}).success).toBe(false);
});
test('DST transition weeks retain seven date-only days',()=>{
 expect(calendarDays('2027-03-28','week')).toHaveLength(7);expect(calendarDays('2027-10-31','week')).toHaveLength(7);expect(shiftCalendarDate('2027-03-28',1)).toBe('2027-03-29');expect(shiftCalendarDate('2027-10-31',1)).toBe('2027-11-01');
});
test('monthly periods contain only their month including leap February',()=>{
 expect(calendarDays('2028-02-15','month')).toHaveLength(29);expect(calendarDays('2027-02-15','month')).toHaveLength(28);expect(calendarDays('2026-12-15','month').at(-1)).toBe('2026-12-31');
});
