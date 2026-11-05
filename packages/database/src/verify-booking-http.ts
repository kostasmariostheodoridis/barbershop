import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {buildApp} from '../../../apps/api/src/app.js';
import {createDatabase,createEmployeeRepository,createAuthRepository,createLiveRepository,createAppointmentRepository,createAvailabilityRepository} from './index.js';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const metadata=JSON.parse(await readFile(`${root}/.local/last-booking-test.json`,'utf8'));
const name=metadata.database;if(typeof name!=='string'||!/^barbershop_test_[a-f0-9]{16}$/.test(name))throw new Error('Dedicated test database required');
const url=new URL(process.env.DATABASE_URL??'');if(url.hostname!=='127.0.0.1'||url.pathname!=='/barbershop')throw new Error('Local master configuration required');url.pathname=`/${name}`;
const database=createDatabase(url.toString());
const freePort=()=>new Promise<number>((resolve,reject)=>{const server=createServer();server.on('error',reject);server.listen(0,'127.0.0.1',()=>{const address=server.address();if(!address||typeof address==='string')return reject(new Error('No port'));const port=address.port;server.close(()=>resolve(port));});});
const port=await freePort(),origin=`http://127.0.0.1:${port}`;
const appointments=createAppointmentRepository(database,'test-only-secret-with-at-least-thirty-two-characters');
const availability=createAvailabilityRepository(database),auth=createAuthRepository(database),live=createLiveRepository(database);const app=buildApp(undefined,{repository:auth,live,appointments,employees:createEmployeeRepository(database),webOrigin:origin,secureCookies:false},availability,{repository:appointments,webOrigin:origin});
const session=randomBytes(32).toString('hex'),headers={cookie:`barbershop_session=${session}`};const streams:AbortController[]=[];
async function openStream(){
 const abort=new AbortController();streams.push(abort);const response=await fetch(`${origin}/api/admin/appointments/events`,{headers,signal:AbortSignal.any([abort.signal,AbortSignal.timeout(30000)])});assert.equal(response.status,200);assert.ok(response.headers.get('content-type')?.startsWith('text/event-stream'));
 const reader=response.body!.getReader(),decoder=new TextDecoder();let buffer='';return{async next(){while(!buffer.includes('\n\n')){const chunk=await reader.read();if(chunk.done)throw new Error('SSE ended unexpectedly');buffer+=decoder.decode(chunk.value,{stream:true});}const index=buffer.indexOf('\n\n'),frame=buffer.slice(0,index);buffer=buffer.slice(index+2);return frame;},async close(){abort.abort();try{await reader.cancel();}catch{}}};
}
function revision(frame:string){assert.ok(frame.includes('event: sync'));const data=JSON.parse(frame.split('data: ')[1]);assert.deepEqual(Object.keys(data),['revision']);return BigInt(data.revision);}
const originalTypes=await readFile(`${root}/apps/web/next-env.d.ts`,'utf8');const originalConfig=await readFile(`${root}/apps/web/tsconfig.json`,'utf8');
let child:ReturnType<typeof spawn>|undefined;
try{
 const sentinel=(await database.pool.query('SELECT name FROM business_settings WHERE singleton')).rows[0]?.name;if(sentinel!=='Fictional booking tests')throw new Error('Test database identity mismatch');
 await database.pool.query('UPDATE business_settings SET cancellation_notice_minutes=0');
 const owner=(await database.pool.query("SELECT id FROM staff_users WHERE role='owner' LIMIT 1")).rows[0].id;await auth.createSession(createHash('sha256').update(session).digest('hex'),owner,new Date(Date.now()+120000));
 const address=await app.listen({port:0,host:'127.0.0.1'});
 child=spawn(process.execPath,[`${root}/node_modules/next/dist/bin/next`,'dev','--webpack','--hostname','127.0.0.1','--port',String(port)],{cwd:`${root}/apps/web`,env:{...process.env,API_INTERNAL_URL:address,WEB_ORIGIN:origin,BARBERSHOP_HTTP_TEST:'1',NEXT_TELEMETRY_DISABLED:'1',WATCHPACK_POLLING:'true'},stdio:'ignore'});
 let ready=false;for(let attempt=0;attempt<80;attempt++){try{const response=await fetch(`${origin}/booking`);if(response.status===200){ready=true;break;}}catch{}await new Promise(resolve=>setTimeout(resolve,250));}assert.ok(ready,'Isolated frontend did not start');
 const denied=await fetch(`${origin}/api/admin/appointments/events`);assert.equal(denied.status,401);await denied.body?.cancel();
 let stream=await openStream();const baseline=revision(await stream.next());
 const snapshotBefore=await live.revision();const rollback=await database.pool.connect();try{await rollback.query('BEGIN');await rollback.query('UPDATE appointments SET version=version');await rollback.query('ROLLBACK');}finally{rollback.release();}assert.equal(await live.revision(),snapshotBefore);
 const context=await availability.context();const tomorrow=new Date(`${context.today}T00:00:00Z`);tomorrow.setUTCDate(tomorrow.getUTCDate()+2);const date=tomorrow.toISOString().slice(0,10);
 const service=context.services[0],employee=context.employees[0];
 const query=new URLSearchParams({serviceId:service.id,employeeId:employee.id,date});
 const slots=await(await fetch(`${origin}/api/public/availability?${query}`)).json();assert.ok(slots.slots.length);
 const input={requestId:randomUUID(),serviceId:service.id,employeeId:employee.id,startAt:slots.slots[0].startAt,expectedPriceCents:service.priceCents,expectedDurationMinutes:service.durationMinutes,customerName:'HTTP fictional customer',telephone:'6900000001',email:''};
 const post=(path:string,body:unknown,token?:string)=>fetch(`${origin}${path}`,{method:'POST',headers:{'Content-Type':'application/json',origin,...(token?{authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)});
 const created=await post('/api/public/bookings',input);assert.equal(created.status,201);const booking=await created.json();assert.equal(booking.status,'confirmed');assert.ok(revision(await stream.next())>baseline);await stream.close();
 const retry=await(await post('/api/public/bookings',input)).json();assert.equal(retry.id,booking.id);
 assert.equal((await post('/api/public/bookings',{...input,requestId:randomUUID()})).status,409);
 const loaded=await fetch(`${origin}/api/public/appointment`,{headers:{authorization:`Bearer ${booking.managementToken}`}});assert.equal(loaded.status,200);assert.equal((await loaded.json()).reference,booking.reference);
 const rescheduleQuery=new URLSearchParams({date,employeeId:employee.id});
 const preview=await fetch(`${origin}/api/public/appointment/reschedule-options?${rescheduleQuery}`,{headers:{authorization:`Bearer ${booking.managementToken}`}});assert.equal(preview.status,200);
 const options=await preview.json();const target=options.availability.slots.find((slot:{startAt:string})=>slot.startAt!==booking.startAt);assert.ok(target);
 const change={requestId:randomUUID(),expectedVersion:booking.version,employeeId:employee.id,startAt:target.startAt};
 const movedResponse=await post('/api/public/appointment/reschedule',change,booking.managementToken);assert.equal(movedResponse.status,200);const moved=await movedResponse.json();assert.equal(moved.startAt,target.startAt);assert.equal(moved.version,2);
 stream=await openStream();assert.ok(revision(await stream.next())>baseline);const calendar=await(await fetch(`${origin}/api/admin/appointments?date=${date}`,{headers})).json();assert.equal(calendar.appointments.find((row:{id:string})=>row.id===booking.id).startAt,moved.startAt);
 const weeklyResponse=await fetch(`${origin}/api/admin/appointments?date=${date}&view=week&employeeId=${employee.id}`,{headers});assert.equal(weeklyResponse.status,200);const weekly=await weeklyResponse.json();assert.ok(weekly.employees.some((staff:{id:string})=>staff.id===employee.id));assert.ok(weekly.appointments.some((row:{id:string})=>row.id===booking.id));assert.ok(weekly.appointments.every((row:{employeeId:string})=>row.employeeId===employee.id));
 const repeated=await(await post('/api/public/appointment/reschedule',change,booking.managementToken)).json();assert.equal(repeated.version,2);
 assert.equal((await post('/api/public/appointment/cancel',{},booking.managementToken)).status,200);
 assert.ok(revision(await stream.next())>baseline);
 const logout=await fetch(`${origin}/api/auth/logout`,{method:'POST',headers:{...headers,origin,'Content-Type':'application/json'},body:'{}'});assert.equal(logout.status,200);assert.ok((await stream.next()).includes('event: auth'));await stream.close();
 const after=await(await fetch(`${origin}/api/public/availability?${query}`)).json();assert.ok(after.slots.some((slot:{startAt:string})=>slot.startAt===input.startAt));
 console.log('Real isolated HTTP frontend → API → PostgreSQL flow passed: availability, create, idempotent retry, conflict, private receipt, reschedule preview/move/retry, cancellation, released slot, live stream, rollback, offline reschedule/reconnect/full calendar sync, filtered weekly snapshot/staff choices and logout revocation. No master data changed.');
}finally{
 for(const stream of streams)stream.abort();
 if(child){const exited=new Promise<void>(resolve=>child!.once('exit',()=>resolve()));if(child.exitCode===null){child.kill('SIGTERM');await exited;}}
 await app.close();await database.pool.end();
 await writeFile(`${root}/apps/web/next-env.d.ts`,originalTypes);await writeFile(`${root}/apps/web/tsconfig.json`,originalConfig);
}
