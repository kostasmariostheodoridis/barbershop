import {expect,test,vi} from 'vitest';
import {BookingFailure,type AppointmentRepository,type AuthRepository} from '@barbershop/database';
import {buildApp} from './app.js';
const id='00000000-0000-4000-8000-000000000001',service='00000000-0000-4000-8000-000000000002';
const origin='http://127.0.0.1:3000',token='a'.repeat(64);
const input={requestId:'00000000-0000-4000-8000-000000000003',serviceId:service,employeeId:'any',startAt:'2026-11-05T07:00:00Z',expectedPriceCents:1600,expectedDurationMinutes:30,customerName:'Fictional Customer',telephone:'6900000000',email:''};
const receipt={id,employeeId:id,version:1,canReschedule:true,reference:'B-TEST',serviceName:'Test',employeeName:'Test barber',startAt:input.startAt,endAt:'2026-11-05T07:30:00Z',durationMinutes:30,priceCents:1600,timezone:'Europe/Athens',status:'confirmed' as const,managementToken:token,canCancel:true};
function fixture(role:'owner'|'employee'|null='owner'){
 const options={booking:receipt,today:'2026-11-04',lastDate:'2027-01-03',employees:[],availability:{date:'2026-11-05',timezone:'Europe/Athens',durationMinutes:30,slots:[]}};
 const appointments:AppointmentRepository={outcome:vi.fn(async()=>receipt),rescheduleOptions:vi.fn(async()=>options),rescheduleOptionsForOwner:vi.fn(async()=>options),reschedule:vi.fn(async()=>({...receipt,version:2})),rescheduleForOwner:vi.fn(async()=>({...receipt,version:2})),create:vi.fn(async()=>receipt),receipt:vi.fn(async()=>receipt),cancel:vi.fn(async()=>({...receipt,status:'cancelled' as const,canCancel:false})),cancelForOwner:vi.fn(async()=>({...receipt,status:'cancelled' as const,canCancel:false})),list:vi.fn(async()=>[]),availabilityForOwner:vi.fn(async q=>({date:q.date,timezone:'Europe/Athens',durationMinutes:30,slots:[]}))};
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

test('customer rescheduling validates bearer, origin and version before invoking repository',async()=>{
 const {app,appointments}=fixture();const body={requestId:input.requestId,expectedVersion:1,employeeId:id,startAt:input.startAt};
 try{
  expect((await app.inject('/api/public/appointment/reschedule-options?date=2026-11-05&employeeId=any')).statusCode).toBe(404);
  const options=await app.inject({url:'/api/public/appointment/reschedule-options?date=2026-11-05&employeeId=any',headers:{authorization:`Bearer ${token}`}});
  expect(options.statusCode).toBe(200);expect(options.headers['cache-control']).toBe('no-store');
  expect(appointments.rescheduleOptions).toHaveBeenCalledWith(token,{date:'2026-11-05',employeeId:'any'});
  expect((await app.inject({method:'POST',url:'/api/public/appointment/reschedule',headers:{authorization:`Bearer ${token}`},payload:body})).statusCode).toBe(403);
  const headers={origin,authorization:`Bearer ${token}`};
  expect((await app.inject({method:'POST',url:'/api/public/appointment/reschedule',headers,payload:{...body,expectedVersion:0}})).statusCode).toBe(400);
  expect((await app.inject({method:'POST',url:'/api/public/appointment/reschedule',headers,payload:body})).json().version).toBe(2);
  expect(appointments.reschedule).toHaveBeenCalledWith(token,body);
  vi.mocked(appointments.reschedule).mockRejectedValueOnce(new BookingFailure(409,'Η νέα ώρα δεν είναι διαθέσιμη.'));
  expect((await app.inject({method:'POST',url:'/api/public/appointment/reschedule',headers,payload:body})).statusCode).toBe(409);
 }finally{await app.close();}
});
test('owner rescheduling passes trusted actor and blocks anonymous or employee accounts',async()=>{
 const body={requestId:input.requestId,expectedVersion:1,employeeId:id,startAt:input.startAt};
 for(const role of ['owner','employee',null] as const){
  const {app,appointments}=fixture(role);const headers={origin,cookie:`barbershop_session=${token}`};
  try{
   const expected=role==='owner'?200:role?403:401;
   expect((await app.inject({url:`/api/admin/appointments/${id}/reschedule-options?date=2026-11-05&employeeId=any`,headers})).statusCode).toBe(expected);
   expect((await app.inject({method:'POST',url:`/api/admin/appointments/${id}/reschedule`,headers,payload:body})).statusCode).toBe(expected);
   if(role==='owner')expect(appointments.rescheduleForOwner).toHaveBeenCalledWith(id,body,id);
   else{expect(appointments.rescheduleForOwner).not.toHaveBeenCalled();expect(appointments.rescheduleOptionsForOwner).not.toHaveBeenCalled();}
  }finally{await app.close();}
 }
});
test('owner calendar supports bounded week and employee filters while validating query parameters',async()=>{
 const {app,appointments}=fixture();const headers={cookie:`barbershop_session=${token}`};
 try{
  expect((await app.inject({url:`/api/admin/appointments?date=2026-11-05&view=week&employeeId=${id}`,headers})).statusCode).toBe(200);
  expect(appointments.list).toHaveBeenCalledWith('2026-11-05',{view:'week',employeeId:id});
  expect((await app.inject({url:'/api/admin/appointments?date=2026-11-05',headers})).json()).toHaveProperty('employees');
  expect(appointments.list).toHaveBeenLastCalledWith('2026-11-05',{view:'day',employeeId:undefined});
  for(const query of ['date=2026-02-30','date=2026-11-05&view=year','date=2026-11-05&employeeId=any','date=2026-11-05&endDate=2027-12-31'])expect((await app.inject({url:`/api/admin/appointments?${query}`,headers})).statusCode).toBe(400);
 }finally{await app.close();}
});
test('outcome updates require owner, same origin and validated version',async()=>{
 for(const role of ['owner','employee',null] as const){const{app,appointments}=fixture(role);try{
 const headers={origin,cookie:`barbershop_session=${token}`},url=`/api/admin/appointments/${id}/outcome`,payload={status:'completed',expectedVersion:1};
 expect((await app.inject({method:'POST',url,headers,payload})).statusCode).toBe(role==='owner'?200:role?403:401);
 if(role==='owner'){expect(appointments.outcome).toHaveBeenCalledWith(id,'completed',1,id);expect((await app.inject({method:'POST',url,headers,payload:{...payload,expectedVersion:0}})).statusCode).toBe(400);expect((await app.inject({method:'POST',url,headers:{cookie:headers.cookie},payload})).statusCode).toBe(403);}else expect(appointments.outcome).not.toHaveBeenCalled();
 }finally{await app.close();}}
});
