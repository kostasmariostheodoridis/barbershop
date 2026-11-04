"use client";
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {rescheduleOptionsSchema,bookingConfirmationSchema,type BookingConfirmation,type RescheduleOptions} from '@barbershop/contracts';
type Booking=Pick<BookingConfirmation,'id'|'employeeId'|'startAt'|'timezone'|'version'|'serviceName'|'durationMinutes'|'priceCents'>;
const localDate=(instant:string,timezone:string)=>{const parts=new Intl.DateTimeFormat('en',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(instant));return ['year','month','day'].map(type=>parts.find(part=>part.type===type)!.value).join('-');};
export default function RescheduleForm({booking,token,mode='customer',onSaved,onClose}:{booking:Booking;token?:string;mode?:'customer'|'owner';onSaved:(booking:BookingConfirmation)=>void;onClose:()=>void}){
 const [date,setDate]=useState(localDate(booking.startAt,booking.timezone));const [employeeId,setEmployee]=useState(booking.employeeId);const [selected,setSelected]=useState('');
 const [options,setOptions]=useState<RescheduleOptions|null>(null);const [loading,setLoading]=useState(true);const [pending,setPending]=useState(false);const [uncertain,setUncertain]=useState(false);const [error,setError]=useState('');const [saveError,setSaveError]=useState('');const [revision,setRevision]=useState(0);const requestId=useRef<string|null>(null);
 const prefix=mode==='owner'?`/api/admin/appointments/${booking.id}`:'/api/public/appointment';const locked=pending||uncertain;
 useEffect(()=>{
  const controller=new AbortController();setSelected('');setError('');setLoading(true);
  if(!date){setOptions(null);setLoading(false);return()=>controller.abort();}
  void(async()=>{try{
   const response=await fetch(`${prefix}/reschedule-options?${new URLSearchParams({date,employeeId})}`,{headers:token?{Authorization:`Bearer ${token}`}:{},cache:'no-store',signal:controller.signal});
   if(response.status===401&&mode==='owner'){window.location.assign('/admin/login');return;}
   const data=await response.json();if(!response.ok){if(!controller.signal.aborted)setError(data.message??'Δεν φορτώθηκαν οι διαθέσιμες ώρες.');return;}
   const options=rescheduleOptionsSchema.parse(data);if(!controller.signal.aborted)setOptions(options);
  }catch{if(!controller.signal.aborted)setError('Δεν φορτώθηκαν οι διαθέσιμες ώρες. Δοκίμασε ξανά.');}finally{if(!controller.signal.aborted)setLoading(false);}})();
  return()=>controller.abort();
 },[date,employeeId,booking.id,booking.version,prefix,token,mode,revision]);
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!options||!selected)return;setSaveError('');setPending(true);if(!requestId.current)requestId.current=crypto.randomUUID();
  try{
   const response=await fetch(`${prefix}/reschedule`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({requestId:requestId.current,expectedVersion:options.booking.version,employeeId,startAt:selected})});
   const data=await response.json();if(!response.ok){setSaveError(data.message??'Η αλλαγή δεν επιβεβαιώθηκε.');if(response.status>=500||response.status===429){setUncertain(true);return;}setUncertain(false);requestId.current=null;if(response.status===409)setRevision(value=>value+1);return;}
   setUncertain(false);onSaved(bookingConfirmationSchema.parse(data));
  }catch{setUncertain(true);setSaveError('Η απάντηση δεν έφτασε. Επανάλαβε την ίδια επιβεβαίωση ή ανανέωσε τη διαχείριση του ραντεβού για να ελέγξεις την τελική ώρα.');}
  finally{setPending(false);}
 }
 const slots=options?.availability.slots??[];const current=options?.booking??booking;
 return <form className="booking-form reschedule-form" onSubmit={save} aria-labelledby="reschedule-heading"><h2 id="reschedule-heading">Αλλαγή ημέρας ή ώρας</h2>
  <p>{booking.serviceName} · {booking.durationMinutes} λεπτά · {new Intl.NumberFormat('el-GR',{style:'currency',currency:'EUR'}).format(booking.priceCents/100)}. Η αρχική τιμή και διάρκεια διατηρούνται.</p>
  <p className="field-hint">Τρέχον ραντεβού: {new Intl.DateTimeFormat('el-GR',{timeZone:current.timezone,dateStyle:'medium',timeStyle:'short'}).format(new Date(current.startAt))}. Η θέση διατηρείται μέχρι να ολοκληρωθεί επιτυχώς η αλλαγή.</p>
  <label htmlFor="reschedule-employee">Κουρέας</label><select id="reschedule-employee" value={employeeId} disabled={locked||!options} onChange={event=>setEmployee(event.target.value)}><option value="any">Οποιοσδήποτε διαθέσιμος</option>{options&&!options.employees.some(employee=>employee.id===employeeId)&&employeeId!=='any'&&<option value={employeeId} disabled>Ο προηγούμενος κουρέας δεν είναι διαθέσιμος</option>}{options?.employees.map(employee=><option key={employee.id} value={employee.id}>{employee.name}</option>)}</select>
  <label htmlFor="reschedule-date">Νέα ημερομηνία</label><input id="reschedule-date" type="date" value={date} min={options?.today} max={options?.lastDate} disabled={locked} required onChange={event=>setDate(event.target.value)}/>
  <label htmlFor="reschedule-time">Νέα διαθέσιμη ώρα</label><select id="reschedule-time" value={selected} disabled={locked||loading||!slots.length||Boolean(error)} onChange={event=>setSelected(event.target.value)} required><option value="">{loading?'Αναζήτηση ωρών…':slots.length?'Επίλεξε νέα ώρα':'Δεν υπάρχουν διαθέσιμες ώρες'}</option>{slots.map(slot=><option key={slot.startAt} value={slot.startAt}>{slot.label}{slots.some(other=>other.startAt!==slot.startAt&&other.label===slot.label)?` (UTC${slot.utcOffset})`:''}</option>)}</select>
  {loading&&<p role="status">Ελέγχουμε τη νέα διαθεσιμότητα…</p>}{!loading&&!error&&!slots.length&&<p role="status">Δοκίμασε άλλη ημέρα ή κουρέα.</p>}{error&&<p className="form-error" role="alert">{error}</p>}{saveError&&<p className="form-error" role="alert">{saveError}</p>}
  <button className="button" disabled={pending||loading||!selected||Boolean(error)} type="submit">{pending?'Μεταφορά…':uncertain?'Επανάληψη επιβεβαίωσης':'Επιβεβαίωση νέας ώρας'}</button>
  <button className="secondary-button" disabled={locked} type="button" onClick={onClose}>Ακύρωση αλλαγής</button>
 </form>;
}
