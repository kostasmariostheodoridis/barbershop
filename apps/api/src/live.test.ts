import {expect,test} from 'vitest';
import type {AuthRepository} from '@barbershop/database';
import {buildApp} from './app.js';
const origin='http://127.0.0.1:3000',token='a'.repeat(64),id='00000000-0000-4000-8000-000000000001';
function fixture(role:'owner'|'employee'|null='owner'){
 let currentRole=role,revision='1';
 const repository:AuthRepository={async findUser(){return null;},async createSession(){},async revokeSession(){currentRole=null;},async getSession(){return currentRole?{id,username:'fictional',role:currentRole}:null;}};
 return{app:buildApp(undefined,{repository,live:{async revision(){return revision;}},webOrigin:origin,secureCookies:false}),revoke:()=>{currentRole=null;},change:()=>{revision='2';}};
}
function eventReader(response:Response){const reader=response.body!.getReader(),decoder=new TextDecoder();let buffer='';return{async next(){while(!buffer.includes('\n\n')){const chunk=await reader.read();if(chunk.done)throw new Error('Stream ended');buffer+=decoder.decode(chunk.value,{stream:true});}const index=buffer.indexOf('\n\n'),frame=buffer.slice(0,index);buffer=buffer.slice(index+2);return frame;},async close(){await reader.cancel();}};}
test('calendar stream denies anonymous, employee and foreign-origin access',async()=>{
 for(const role of [null,'employee','owner'] as const){const {app}=fixture(role);try{
  const response=await app.inject({url:'/api/admin/appointments/events',headers:{...(role?{cookie:`barbershop_session=${token}`}:{}) ,...(role==='owner'?{origin:'https://foreign.invalid'}:{})}});
  expect(response.statusCode).toBe(role===null?401:403);expect(response.headers['cache-control']).toBe('no-store');
 }finally{await app.close();}}
});
test('SSE sends only revision, revalidates sessions and always synchronizes a reconnect',async()=>{
 const {app,revoke,change}=fixture();const streams:ReturnType<typeof eventReader>[]=[];
 try{
  const url=await app.listen({port:0,host:'127.0.0.1'});const headers={cookie:`barbershop_session=${token}`,origin};
  const response=await fetch(`${url}/api/admin/appointments/events`,{headers,signal:AbortSignal.timeout(12000)});expect(response.headers.get('content-type')).toContain('text/event-stream');
  const stream=eventReader(response);streams.push(stream);expect(await stream.next()).toContain('data: {"revision":"1"}');
  change();const frame=await stream.next();expect(frame).toContain('data: {"revision":"2"}');expect(frame).not.toContain(token);expect(frame).not.toContain('fictional');await stream.close();streams.pop();
  const reconnected=eventReader(await fetch(`${url}/api/admin/appointments/events`,{headers:{...headers,'Last-Event-ID':'2'},signal:AbortSignal.timeout(12000)}));streams.push(reconnected);expect(await reconnected.next()).toContain('event: sync');
  revoke();expect(await reconnected.next()).toContain('event: auth');
 }finally{for(const stream of streams)await stream.close();await app.close();}
},15000);
test('concurrent streams are bounded and server shutdown closes active streams',async()=>{
 const {app}=fixture();const readers:ReadableStreamDefaultReader<Uint8Array>[]=[];
 try{
  const url=await app.listen({port:0,host:'127.0.0.1'}),headers={cookie:`barbershop_session=${token}`};
  const responses=await Promise.all(Array.from({length:5},()=>fetch(`${url}/api/admin/appointments/events`,{headers,signal:AbortSignal.timeout(12000)})));
  expect(responses.filter(r=>r.status===200)).toHaveLength(4);expect(responses.filter(r=>r.status===429)).toHaveLength(1);
  for(const response of responses){if(response.status===200){const reader=response.body!.getReader();readers.push(reader);await reader.read();}else await response.body?.cancel();}
  await app.close();for(const reader of readers)expect((await reader.read()).done).toBe(true);
 }finally{for(const reader of readers)await reader.cancel();await app.close();}
},15000);
