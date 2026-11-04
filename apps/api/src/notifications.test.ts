import {expect,test,vi} from 'vitest';
import {createNotificationWorker,createMailpitTransport,renderNotification} from './notifications.js';
import type {NotificationPayload,NotificationRepository} from '@barbershop/database';
const secret='test-secret-with-more-than-thirty-two-characters';
const payload:NotificationPayload={kind:'created',appointmentId:'00000000-0000-4000-8000-000000000001',requestId:'00000000-0000-4000-8000-000000000002',reference:'B-TEST',customerName:'Fictional customer',email:'fictional@example.invalid',serviceName:'Κούρεμα',employeeName:'Fictional barber',startAt:'2026-11-05T07:00:00Z',endAt:'2026-11-05T07:30:00Z',durationMinutes:30,priceCents:1600,timezone:'Europe/Athens',businessName:'Δοκιμαστικό κουρείο',details:{}};
test('Greek messages contain immutable appointment details and stable private link',()=>{
 const first=renderNotification(payload,'1',secret,'http://127.0.0.1:3000');
 expect(first.subject).toContain('Επιβεβαίωση');expect(first.text).toContain('09:00');expect(first.text).toContain('16,00');expect(first.text).toContain('/booking/manage#token=');
 const changed=renderNotification({...payload,kind:'rescheduled',details:{from:{startAt:payload.startAt}},startAt:'2026-11-06T08:00:00Z'},'2',secret,'http://127.0.0.1:3000');
 expect(changed.subject).toContain('Αλλαγή');expect(changed.text).toContain('Προηγούμενη ώρα');expect(changed.text.match(/token=([a-f0-9]+)/)?.[1]).toBe(first.text.match(/token=([a-f0-9]+)/)?.[1]);
 const cancelled=renderNotification({...payload,kind:'cancelled'},'3',secret,'http://127.0.0.1:3000');expect(cancelled.text).toContain('ακυρώθηκε');expect(cancelled.text).not.toContain('Πληρωμή στο κουρείο');
 expect(first.messageId).toBe(renderNotification(payload,'1',secret,'http://127.0.0.1:3000').messageId);
});
test('Mailpit transport and management origin reject remote or redirecting configuration',()=>{
 for(const url of ['https://example.com','http://example.com','http://127.0.0.1@evil.invalid','http://127.0.0.1/path']){
  expect(()=>createMailpitTransport(url)).toThrow();expect(()=>renderNotification(payload,'1',secret,url)).toThrow();
 }
});
test('worker records success, persists failures and never sends invalid payload',async()=>{
 const job={id:'1',leaseToken:'test',attempts:1,payload};
 const repository:NotificationRepository={claim:vi.fn(async()=>job),deliverReminder:vi.fn(async(_job,send)=>{await send();return true;}),sent:vi.fn(async()=>{}),failed:vi.fn(async()=>{})};const send=vi.fn(async()=>{});
 const worker=createNotificationWorker(repository,send,secret,'http://127.0.0.1:3000');
 await worker.runOnce();expect(send).toHaveBeenCalledTimes(1);expect(repository.sent).toHaveBeenCalledWith(job);
 send.mockRejectedValueOnce(new Error('provider unavailable'));await worker.runOnce();expect(repository.failed).toHaveBeenCalledWith(job);
 vi.mocked(repository.claim).mockResolvedValueOnce({...job,payload:{}});await worker.runOnce();expect(send).toHaveBeenCalledTimes(2);
 vi.mocked(repository.claim).mockResolvedValueOnce(null);expect(await worker.runOnce()).toBe(false);await worker.stop();
});
test('reminder wording uses the appointment time without promising tomorrow after a delayed retry',()=>{
 const mail=renderNotification({...payload,kind:'reminder'},'4',secret,'http://127.0.0.1:3000');
 expect(mail.subject).toContain('Υπενθύμιση');expect(mail.text).toContain('Σου υπενθυμίζουμε');expect(mail.text).toContain('09:00');expect(mail.text).not.toContain('αύριο');expect(mail.text).toContain('/booking/manage#token=');
});
test('reminder delivery uses the repository guard and skips a superseded claim',async()=>{
 const job={id:'5',leaseToken:'test',attempts:1,jobType:'reminder',payload:{...payload,kind:'reminder'}};
 const repository:NotificationRepository={claim:vi.fn(async()=>job),deliverReminder:vi.fn(async()=>false),sent:vi.fn(async()=>{}),failed:vi.fn(async()=>{})};
 const send=vi.fn(async()=>{});const worker=createNotificationWorker(repository,send,secret,'http://127.0.0.1:3000');
 await worker.runOnce();expect(repository.deliverReminder).toHaveBeenCalledWith(job,expect.any(Function));expect(send).not.toHaveBeenCalled();expect(repository.sent).not.toHaveBeenCalled();expect(repository.failed).not.toHaveBeenCalled();
 vi.mocked(repository.deliverReminder).mockImplementationOnce(async(_job,deliver)=>{await deliver();return true;});await worker.runOnce();expect(send).toHaveBeenCalledTimes(1);await worker.stop();
});
