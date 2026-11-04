import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { bookingInputSchema, rescheduleQuerySchema, rescheduleInputSchema } from '@barbershop/contracts';
import { BookingFailure, type AppointmentRepository } from '@barbershop/database';
export function bookingError(error:unknown,reply:FastifyReply) {
  if(error instanceof BookingFailure)return reply.code(error.statusCode).send({message:error.message});
  throw error;
}
export async function registerBookings(app:FastifyInstance,repository:AppointmentRepository,webOrigin:string) {
  await app.register(rateLimit,{global:false});
  const origin=async(request:FastifyRequest,reply:FastifyReply)=>{if(request.headers.origin!==webOrigin)return reply.code(403).send({message:'Η ενέργεια δεν επιτρέπεται.'});};
  const bearer=(request:FastifyRequest)=>/^Bearer ([a-f0-9]{64})$/.exec(request.headers.authorization??'')?.[1];
  app.post('/api/public/bookings',{bodyLimit:4096,onRequest:origin,config:{rateLimit:{max:5,timeWindow:'1 minute'}}},async(request,reply)=>{
    reply.header('Cache-Control','no-store');const input=bookingInputSchema.safeParse(request.body);
    if(!input.success)return reply.code(400).send({message:'Έλεγξε το όνομα, το τηλέφωνο, το email και την επιλεγμένη ώρα.'});
    try{return reply.code(201).send(await repository.create(input.data));}catch(error){return bookingError(error,reply);}
  });
  app.get('/api/public/appointment',{config:{rateLimit:{max:60,timeWindow:'1 minute'}}},async(request,reply)=>{
    reply.header('Cache-Control','no-store');const token=bearer(request);if(!token)return reply.code(404).send({message:'Ο σύνδεσμος δεν είναι έγκυρος.'});
    const result=await repository.receipt(token);if(!result)return reply.code(404).send({message:'Ο σύνδεσμος δεν είναι έγκυρος.'});return result;
  });
  app.post('/api/public/appointment/cancel',{bodyLimit:1024,onRequest:origin,config:{rateLimit:{max:10,timeWindow:'1 minute'}}},async(request,reply)=>{
    reply.header('Cache-Control','no-store');const token=bearer(request);if(!token)return reply.code(404).send({message:'Ο σύνδεσμος δεν είναι έγκυρος.'});
    try{return await repository.cancel(token);}catch(error){return bookingError(error,reply);}
  });
  app.get('/api/public/appointment/reschedule-options',{config:{rateLimit:{max:60,timeWindow:'1 minute'}}},async(request,reply)=>{
    reply.header('Cache-Control','no-store');const token=bearer(request);if(!token)return reply.code(404).send({message:'Ο σύνδεσμος δεν είναι έγκυρος.'});
    const query=rescheduleQuerySchema.safeParse(request.query);if(!query.success)return reply.code(400).send({message:'Επίλεξε έγκυρη ημέρα και κουρέα.'});
    try{return await repository.rescheduleOptions(token,query.data);}catch(error){return bookingError(error,reply);}
  });
  app.post('/api/public/appointment/reschedule',{bodyLimit:1024,onRequest:origin,config:{rateLimit:{max:10,timeWindow:'1 minute'}}},async(request,reply)=>{
    reply.header('Cache-Control','no-store');const token=bearer(request);if(!token)return reply.code(404).send({message:'Ο σύνδεσμος δεν είναι έγκυρος.'});
    const input=rescheduleInputSchema.safeParse(request.body);if(!input.success)return reply.code(400).send({message:'Έλεγξε τη νέα ώρα και την έκδοση του ραντεβού.'});
    try{return await repository.reschedule(token,input.data);}catch(error){return bookingError(error,reply);}
  });

}
