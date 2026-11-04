import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {LiveRepository} from '@barbershop/database';
import type {SessionUser} from '@barbershop/contracts';
export function registerLive(app:FastifyInstance,repository:LiveRepository,authorize:(request:FastifyRequest)=>Promise<SessionUser|null>,webOrigin:string){
 let closing=false;const connections=new Map<string,number>();const closers=new Set<()=>void>();
 app.addHook('preClose',async()=>{closing=true;for(const close of [...closers])close();});
 app.get('/api/admin/appointments/events',{config:{rateLimit:{max:60,timeWindow:'1 minute'}}},async(request,reply:FastifyReply)=>{
  reply.header('Cache-Control','no-store');
  if(request.headers.origin&&request.headers.origin!==webOrigin)return reply.code(403).send({message:'Η ενέργεια δεν επιτρέπεται.'});
  const user=await authorize(request);if(!user)return reply.code(401).send({message:'Απαιτείται σύνδεση.'});
  if(user.role!=='owner')return reply.code(403).send({message:'Απαιτούνται δικαιώματα ιδιοκτήτη.'});
  const initial=await repository.revision();
  if(!/^\d{1,20}$/.test(initial))throw new Error('Invalid live revision');
  if((connections.get(user.id)??0)>=4||closers.size>=32)return reply.code(429).send({message:'Υπάρχουν ήδη πολλές ανοιχτές συνδέσεις ημερολογίου.'});
  if(closing)return reply.code(503).send({message:'Η ζωντανή ενημέρωση επανεκκινείται.'});
  reply.hijack();
  const raw=reply.raw;raw.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no','Connection':'keep-alive'});raw.flushHeaders();
  connections.set(user.id,(connections.get(user.id)??0)+1);
  let closed=false,running=false,revision=initial,ticks=0;let timer:ReturnType<typeof setInterval>;let lifetime:ReturnType<typeof setTimeout>;
  const close=()=>{if(closed)return;closed=true;clearInterval(timer);clearTimeout(lifetime);closers.delete(close);const count=(connections.get(user.id)??1)-1;if(count)connections.set(user.id,count);else connections.delete(user.id);if(!raw.destroyed)raw.end();};
  const send=(frame:string)=>{if(closed||raw.destroyed){close();return;}if(!raw.write(frame))close();};
  closers.add(close);raw.once('close',close);raw.once('error',close);
  // Always send a synchronization signal, even when Last-Event-ID matches: the client reloads authoritative data.
  send(`retry: 3000\nid: ${revision}\nevent: sync\ndata: ${JSON.stringify({revision})}\n\n`);
  timer=setInterval(()=>{if(running||closed)return;running=true;void(async()=>{
   try{const current=await authorize(request);if(closed)return;
    if(!current||current.role!=='owner'||current.id!==user.id){send('event: auth\ndata: {}\n\n');close();return;}
    const latest=await repository.revision();if(closed)return;if(!/^\d{1,20}$/.test(latest))throw new Error('Invalid live revision');
    if(latest!==revision){revision=latest;send(`id: ${revision}\nevent: sync\ndata: ${JSON.stringify({revision})}\n\n`);}
    else if(++ticks%15===0)send(': heartbeat\n\n');
   }catch{close();}finally{running=false;}
  })();},1000);timer.unref();lifetime=setTimeout(close,5*60*1000);lifetime.unref();
  if(closed){clearInterval(timer);clearTimeout(lifetime);}
 });
}
