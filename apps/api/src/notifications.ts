import {createHmac} from 'node:crypto';
import {notificationPayloadSchema,type NotificationPayload,type NotificationRepository} from '@barbershop/database';
export type Mail={to:string;name:string;subject:string;text:string;messageId:string};
export type MailTransport=(mail:Mail)=>Promise<void>;
function loopbackOrigin(value:string){const url=new URL(value);if(url.protocol!=='http:'||!['127.0.0.1','localhost'].includes(url.hostname)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Only a local demo origin is supported');return url.origin;}
export function renderNotification(payload:NotificationPayload,jobId:string,secret:string,webOrigin:string):Mail{
 if(secret.length<32)throw new Error('Strong installation secret required');
 const origin=loopbackOrigin(webOrigin);
 const token=createHmac('sha256',secret).update(`${payload.appointmentId}:${payload.requestId}`).digest('hex');
 const title={created:'Επιβεβαίωση ραντεβού',rescheduled:'Αλλαγή ραντεβού',cancelled:'Ακύρωση ραντεβού',reminder:'Υπενθύμιση ραντεβού'}[payload.kind];
 const when=(value:string)=>new Intl.DateTimeFormat('el-GR',{timeZone:payload.timezone,dateStyle:'full',timeStyle:'short',hourCycle:'h23'}).format(new Date(value));
 const lines=[`${payload.businessName} — ${title}`,`Γεια σου ${payload.customerName},`,payload.kind==='reminder'?'Σου υπενθυμίζουμε το προγραμματισμένο ραντεβού σου.':payload.kind==='cancelled'?'Το ραντεβού σου ακυρώθηκε.':payload.kind==='rescheduled'?'Το ραντεβού σου μεταφέρθηκε στην παρακάτω ώρα.':'Το ραντεβού σου επιβεβαιώθηκε.',`Κωδικός: ${payload.reference}`,`Υπηρεσία: ${payload.serviceName}`,`Κουρέας: ${payload.employeeName}`,`Ημερομηνία και ώρα: ${when(payload.startAt)}`,`Διάρκεια: ${payload.durationMinutes} λεπτά`,`Τιμή υπηρεσίας: ${new Intl.NumberFormat('el-GR',{style:'currency',currency:'EUR'}).format(payload.priceCents/100)}`];
 if(payload.kind==='rescheduled'&&payload.details.from)lines.push(`Προηγούμενη ώρα: ${when(payload.details.from.startAt)}`);
 if(payload.kind!=='cancelled')lines.push('Πληρωμή στο κουρείο.');
 lines.push('',`Ιδιωτικός σύνδεσμος διαχείρισης: ${origin}/booking/manage#token=${token}`,'Κράτησε τον σύνδεσμο ιδιωτικό. Δίνει πρόσβαση μόνο σε αυτό το ραντεβού.','','ΔΟΚΙΜΑΣΤΙΚΟ EMAIL — αποθηκεύεται μόνο τοπικά στο Mailpit.');
 const identity=createHmac('sha256',secret).update(`notification:${jobId}`).digest('hex');
 return {to:payload.email,name:payload.customerName,subject:`${title} · ${payload.reference}`,text:lines.join('\n'),messageId:`<${identity}@barbershop.invalid>`};
}
export function createMailpitTransport(origin:string):MailTransport{
 const local=loopbackOrigin(origin);
 return async mail=>{
  const response=await fetch(`${local}/api/v1/send`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json'},body:JSON.stringify({From:{Email:'booking@barbershop.invalid',Name:'Barbershop Demo'},To:[{Email:mail.to,Name:mail.name}],Subject:mail.subject,Text:mail.text,Headers:{'Message-ID':mail.messageId},Tags:['barbershop-demo']})});
  if(!response.ok)throw new Error('Local delivery failed');
  await response.body?.cancel();
 };
}
export function createNotificationWorker(repository:NotificationRepository,transport:MailTransport,secret:string,webOrigin:string,onError:()=>void=()=>{}){
 let stopped=false;let timer:ReturnType<typeof setTimeout>|undefined;let inFlight:Promise<void>|undefined;
 async function runOnce(){const job=await repository.claim();if(!job)return false;if(job.attempts>5){await repository.failed(job);return true;}try{
  const payload=notificationPayloadSchema.parse(job.payload);const send=()=>transport(renderNotification(payload,job.id,secret,webOrigin));
  if(job.jobType==='reminder')await repository.deliverReminder(job,send);else{await send();await repository.sent(job);}
 }catch{await repository.failed(job);onError();}return true;}
 async function drain(){try{for(let count=0;count<20&&!stopped;count++)if(!await runOnce())break;}catch{onError();}}
 function tick(){if(stopped)return;inFlight=drain().finally(()=>{inFlight=undefined;if(!stopped){timer=setTimeout(tick,2000);timer.unref();}});}
 return {runOnce,start(){if(!stopped&&!timer&&!inFlight)tick();},async stop(){stopped=true;clearTimeout(timer);await inFlight;}};
}
