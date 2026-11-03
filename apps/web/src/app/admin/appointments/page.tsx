import type {Metadata} from 'next';
import {bookingContextSchema} from '@barbershop/contracts';
import AdminShell from '../admin-shell';
import AppointmentManager from './appointment-manager';
export const metadata:Metadata={title:'Ραντεβού | Διαχείριση',robots:{index:false,follow:false}};
export default async function Page(){
  let context;
  try{const response=await fetch(`${process.env.API_INTERNAL_URL??'http://127.0.0.1:3001'}/api/public/booking-context`,{cache:'no-store'});if(!response.ok)throw new Error();context=bookingContextSchema.parse(await response.json());}
  catch{return <AdminShell current="appointments"><p role="status">Τα ραντεβού δεν φορτώθηκαν. Δοκίμασε ξανά.</p></AdminShell>;}
  return <AdminShell current="appointments"><AppointmentManager context={context}/></AdminShell>;
}
