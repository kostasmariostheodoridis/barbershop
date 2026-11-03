import {expect,test,vi} from 'vitest';
import {BookingFailure,type AppointmentRepository,type AuthRepository} from '@barbershop/database';
import {buildApp} from './app.js';
const id='00000000-0000-4000-8000-000000000001',service='00000000-0000-4000-8000-000000000002';
const origin='http://127.0.0.1:3000',token='a'.repeat(64);
const input={requestId:'00000000-0000-4000-8000-000000000003',serviceId:service,employeeId:'any',startAt:'2026-11-05T07:00:00Z',expectedPriceCents:1600,expectedDurationMinutes:30,customerName:'Fictional Customer',telephone:'6900000000',email:''};
const receipt={id,reference:'B-TEST',serviceName:'Test',employeeName:'Test barber',startAt:input.startAt,endAt:'2026-11-05T07:30:00Z',durationMinutes:30,priceCents:1600,timezone:'Europe/Athens',status:'confirmed' as const,managementToken:token,canCancel:true};
function fixture(role:'owner'|'employee'|null='owner'){
 const appointments:AppointmentRepository={create:vi.fn(async()=>receipt),receipt:vi.fn(async()=>receipt),cancel:vi.fn(async()=>({...receipt,status:'cancelled' as const,canCancel:false})),cancelForOwner:vi.fn(async()=>({...receipt,status:'cancelled' as const,canCancel:false})),list:vi.fn(async()=>[]),availabilityForOwner:vi.fn(async q=>({date:q.date,timezone:'Europe/Athens',durationMinutes:30,slots:[]}))};
 const repository:AuthRepository={async findUser(){return null;},async createSession(){},async revokeSession(){},async getSession(){return role?{id,username:'owner',role}:null;}};
 return{appointments,app:buildApp(undefined,{repository,appointments,webOrigin:origin,secureCookies:false},undefined,{repository:appointments,webOrigin:origin})};
}
test('public bookings require validated details and origin, not an account',async()=>{
 const {app,appointments}=fixture();try{
  expect((await app.inject({method:'POST',url:'/api/public/bookings',headers:{origin},payload:input})).statusCode).toBe(201);
  expect((await app.inject({method:'POST',url:'/api/public/bookings',headers:{origin},payload:{...input,source:'walk_in'}})).statusCode).toBe(400);
  expect((await app.inject({method:'POST',url:'/api/public/bookings',headers:{origin},payload:{...input,telephone:'bad'}})).statusCode).toBe(400);
  expect((await app.inject({method:'POST',url:'/api/public/bookings',headers:{origin:'https://untrusted.example'},payload:input})).statusCode).toBe(403);
  expect(appointments.create).toHaveBeenCalledTimes(1);
 }finally{await app.close();}
});
test('booking conflict is a useful 409 and repeated submissions are rate limited',async()=>{
 const{app,appointments}=fixture();try{
  vi.mocked(appointments.create).mockRejectedValueOnce(new BookingFailure(409,'Η ώρα δεν είναι πλέον διαθέσιμη.'));
  expect((await app.inject({method:'POST',url:'/api/public/bookings',headers:{origin},payload:input})).statusCode).toBe(409);
  for(let index=0;index<5;index++)expect((await app.inject({method:'POST',url:'/api/public/bookings',headers:{origin},payload:input})).statusCode).toBe(index===4?429:201);
 }finally{await app.close();}
});
test('private receipt and cancellation require bearer token; cancellation checks origin',async()=>{
 const{app,appointments}=fixture();try{
  expect((await app.inject('/api/public/appointment')).statusCode).toBe(404);
  const response=await app.inject({url:'/api/public/appointment',headers:{authorization:`Bearer ${token}`}});expect(response.statusCode).toBe(200);expect(response.headers['cache-control']).toBe('no-store');expect(response.json()).not.toHaveProperty('telephone');
  expect((await app.inject({method:'POST',url:'/api/public/appointment/cancel',headers:{authorization:`Bearer ${token}`},payload:{}})).statusCode).toBe(403);
  expect((await app.inject({method:'POST',url:'/api/public/appointment/cancel',headers:{origin,authorization:`Bearer ${token}`},payload:{}})).json().status).toBe('cancelled');expect(appointments.cancel).toHaveBeenCalledWith(token);
 }finally{await app.close();}
});
test('owner creates manual appointments through the same repository with trusted actor/source',async()=>{
 const{app,appointments}=fixture();const headers={origin,cookie:`barbershop_session=${token}`};try{
  expect((await app.inject({method:'POST',url:'/api/admin/appointments',headers,payload:{...input,source:'telephone'}})).statusCode).toBe(201);
  expect(appointments.create).toHaveBeenCalledWith(input,{userId:id,source:'telephone'});
  expect((await app.inject({url:'/api/admin/appointments?date=2026-11-05',headers})).statusCode).toBe(200);
  expect((await app.inject({method:'POST',url:`/api/admin/appointments/${id}/cancel`,headers,payload:{}})).statusCode).toBe(200);
 }finally{await app.close();}
});
test('anonymous and employee accounts cannot read private calendar or create/cancel manual bookings',async()=>{
 for(const role of [null,'employee']as const){const{app,appointments}=fixture(role);const headers={origin,cookie:`barbershop_session=${token}`};try{
  expect((await app.inject({url:'/api/admin/appointments?date=2026-11-05',headers})).statusCode).toBe(role?403:401);
  expect((await app.inject({method:'POST',url:'/api/admin/appointments',headers,payload:{...input,source:'walk_in'}})).statusCode).toBe(role?403:401);
  expect((await app.inject({method:'POST',url:`/api/admin/appointments/${id}/cancel`,headers,payload:{}})).statusCode).toBe(role?403:401);
  expect(appointments.create).not.toHaveBeenCalled();expect(appointments.list).not.toHaveBeenCalled();expect(appointments.cancelForOwner).not.toHaveBeenCalled();
 }finally{await app.close();}}
});
