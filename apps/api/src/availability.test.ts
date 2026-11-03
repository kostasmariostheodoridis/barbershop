import { expect, test, vi } from 'vitest';
import type { AvailabilityRepository } from '@barbershop/database';
import { buildApp } from './app.js';
const id='00000000-0000-4000-8000-000000000001';
function fixture() {
  const repository:AvailabilityRepository={
    context:vi.fn(async()=>({timezone:'Europe/Athens',today:'2026-11-03',lastDate:'2027-01-02',policy:{minimumNoticeMinutes:60,horizonDays:60,slotStepMinutes:15,bufferBeforeMinutes:0,bufferAfterMinutes:0},services:[{id,name:'Test',durationMinutes:30,priceCents:1600}],employees:[]})),
    availability:vi.fn(async query=>({date:query.date,timezone:'Europe/Athens',durationMinutes:30,slots:[]})),
  };
  return {app:buildApp(undefined,undefined,repository),repository};
}
test('public availability is readable without a customer account and validates every query',async()=>{
  const {app,repository}=fixture();
  try {
    const context=await app.inject('/api/public/booking-context');expect(context.statusCode).toBe(200);expect(context.headers['cache-control']).toBe('no-store');
    expect((await app.inject(`/api/public/availability?serviceId=${id}&date=2026-11-04`)).statusCode).toBe(200);
    for(const query of [`serviceId=bad&date=2026-11-04`,`serviceId=${id}&date=2026-02-30`,`serviceId=${id}&date=2026-11-04&employeeId=bad`,`serviceId=${id}&date=2026-11-04&secret=1`]) expect((await app.inject(`/api/public/availability?${query}`)).statusCode).toBe(400);
    expect(repository.availability).toHaveBeenCalledTimes(1);
    vi.mocked(repository.availability).mockRejectedValueOnce(Object.assign(new Error('internal'),{statusCode:404}));
    const missing=await app.inject(`/api/public/availability?serviceId=${id}&date=2026-11-04`);expect(missing.statusCode).toBe(404);expect(missing.body).not.toContain('internal');
  }finally{await app.close();}
});
test('public availability requests are rate limited',async()=>{
  const {app}=fixture();
  try {
    for(let index=0;index<61;index++) expect((await app.inject(`/api/public/availability?serviceId=${id}&date=2026-11-04`)).statusCode).toBe(index===60?429:200);
  }finally{await app.close();}
});
