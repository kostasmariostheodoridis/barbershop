"use client";
import {useEffect,useRef,useState} from 'react';
import {appointmentCalendarSchema,calendarDays,shiftCalendarMonth,shiftCalendarDate,type AdminEmployee,type AdminAppointment,type BookingContext,type BookingConfirmation} from '@barbershop/contracts';
import {useLiveAppointments} from '../../../hooks/use-live-appointments';
import BookingAvailability from '../../booking/booking-availability';
import RescheduleForm from '../../../components/reschedule-form';
const localDay=(instant:string,timezone:string)=>{const parts=new Intl.DateTimeFormat('en',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(instant));return ['year','month','day'].map(type=>parts.find(part=>part.type===type)!.value).join('-');};
const dayLabel=(day:string)=>new Intl.DateTimeFormat('el-GR',{timeZone:'UTC',weekday:'long',day:'numeric',month:'short',year:'numeric'}).format(new Date(`${day}T12:00:00Z`));
export default function AppointmentManager({context}:{context:BookingContext}){
 const [rescheduling,setRescheduling]=useState<AdminAppointment|null>(null);const [notice,setNotice]=useState('');
 const [date,setDate]=useState(context.today);const [view,setView]=useState<'day'|'week'|'month'>('day');const [employeeId,setEmployeeId]=useState('all');const [employees,setEmployees]=useState<AdminEmployee[]>([]);
 const [rows,setRows]=useState<AdminAppointment[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [pending,setPending]=useState('');const refresh=useRef<()=>void>(()=>{});const liveStatus=useLiveAppointments(()=>refresh.current());
 const days=calendarDays(date,view),previous=view==='month'?shiftCalendarMonth(date,-1):shiftCalendarDate(date,view==='week'?-7:-1),next=view==='month'?shiftCalendarMonth(date,1):shiftCalendarDate(date,view==='week'?7:1);
 useEffect(()=>{
  if(!calendarDays(date,view).length){refresh.current=()=>{};setRows([]);setLoading(false);setError('');return;}
  let stopped=false,running=false,queued=false;const controller=new AbortController();setRows([]);setLoading(true);setError('');
  const load=async()=>{
   if(stopped)return;if(running){queued=true;return;}running=true;
   do{queued=false;try{
    const query=new URLSearchParams({date,view,...(employeeId!=='all'?{employeeId}:{})});
    const response=await fetch(`/api/admin/appointments?${query}`,{cache:'no-store',signal:controller.signal});
    if(response.status===401||response.status===403){if(!stopped)window.location.assign('/admin/login');return;}
    if(!response.ok)throw new Error();const data=appointmentCalendarSchema.parse(await response.json());
    if(!stopped){setRows(data.appointments);setEmployees(data.employees);setError('');}
   }catch{if(!stopped)setError('Τα ραντεβού δεν φορτώθηκαν.');}finally{if(!stopped)setLoading(false);}
   }while(queued&&!stopped);running=false;
  };
  refresh.current=()=>{void load();};void load();return()=>{stopped=true;controller.abort();refresh.current=()=>{};};
 },[date,view,employeeId]);
 const time=(instant:string)=>new Intl.DateTimeFormat('el-GR',{timeZone:context.timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(instant));
 async function cancel(row:AdminAppointment){if(!window.confirm(`Να ακυρωθεί το ραντεβού ${row.reference};`))return;setPending(row.id);setError('');try{const response=await fetch(`/api/admin/appointments/${row.id}/cancel`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!response.ok)throw new Error();refresh.current();}catch{setError('Η ακύρωση δεν επιβεβαιώθηκε. Ανανέωσε τη λίστα για έλεγχο.');}finally{setPending('');}}
 async function outcome(row:AdminAppointment,status:'completed'|'no_show'){
  if(!window.confirm(status==='completed'?'Να σημειωθεί ότι το ραντεβού ολοκληρώθηκε;':'Να σημειωθεί ότι ο πελάτης δεν προσήλθε;'))return;
  setPending(row.id);setError('');try{const response=await fetch(`/api/admin/appointments/${row.id}/outcome`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({status,expectedVersion:row.version})});const data=await response.json();if(!response.ok)throw new Error(data.message);setNotice('Η κατάσταση αποθηκεύτηκε.');refresh.current();}catch(error){setError(error instanceof Error?error.message:'Η κατάσταση δεν αποθηκεύτηκε.');}finally{setPending('');}
 }
 function booked(booking:BookingConfirmation){setDate(localDay(booking.startAt,context.timezone));if(employeeId!=='all')setEmployeeId(booking.employeeId);refresh.current();}
 function appointment(row:AdminAppointment){return <li key={row.id}><div><h4>{time(row.startAt)}–{time(row.endAt)} · {row.customerName}</h4>{localDay(row.startAt,context.timezone)!==localDay(new Date(Date.parse(row.endAt)-1).toISOString(),context.timezone)&&<p>Από {dayLabel(localDay(row.startAt,context.timezone))} έως {dayLabel(localDay(row.endAt,context.timezone))}</p>}<p>{row.serviceName} · {row.employeeName}</p><p>{row.telephone} · {row.source==='online'?'Online':row.source==='telephone'?'Τηλεφωνικό':'Στο κατάστημα'}</p><p>{new Intl.NumberFormat('el-GR',{style:'currency',currency:'EUR'}).format(row.priceCents/100)} · {row.reference}</p><span className={row.status==='cancelled'?'status-inactive':'status-active'}>{{confirmed:'Επιβεβαιωμένο',cancelled:'Ακυρωμένο',completed:'Ολοκληρωμένο',no_show:'Δεν προσήλθε'}[row.status]}</span></div>{row.status==='confirmed'&&<div className="schedule-actions"><button className="secondary-button" type="button" disabled={Boolean(pending)} onClick={()=>{setRescheduling(row);setNotice('');}}>Αλλαγή ώρας</button><button className="secondary-button" disabled={Boolean(pending)} onClick={()=>cancel(row)}>{pending===row.id?'Ακύρωση…':'Ακύρωση'}</button></div>}{row.status!=='cancelled'&&Date.parse(row.endAt)<=Date.now()&&<div className="schedule-actions"><button className="secondary-button" disabled={Boolean(pending)||row.status==='completed'} onClick={()=>outcome(row,'completed')}>Ολοκληρώθηκε</button><button className="secondary-button" disabled={Boolean(pending)||row.status==='no_show'} onClick={()=>outcome(row,'no_show')}>Δεν προσήλθε</button></div>}</li>;}
 return <section className="service-manager" aria-labelledby="appointments-heading"><h2 id="appointments-heading">Ραντεβού</h2>
  <p className="field-hint" role="status">{{connecting:'Σύνδεση για αυτόματη ενημέρωση…',live:'Το ημερολόγιο ενημερώνεται ζωντανά.',reconnecting:'Επανασύνδεση… Γίνεται περιοδικός έλεγχος των ραντεβού.',paused:'Η ζωντανή ενημέρωση θα συνεχιστεί όταν επιστρέψεις στην καρτέλα.'}[liveStatus]}</p>
  <div className="calendar-toolbar"><div className="calendar-view" role="group" aria-label="Προβολή ημερολογίου"><button className="secondary-button" aria-pressed={view==='day'} onClick={()=>setView('day')}>Ημέρα</button><button className="secondary-button" aria-pressed={view==='week'} onClick={()=>setView('week')}>Εβδομάδα</button><button className="secondary-button" aria-pressed={view==='month'} onClick={()=>setView('month')}>Μήνας</button></div>
   <label>Ημερομηνία<input className="form-select" type="date" min="0001-01-01" max="9999-12-31" value={date} onChange={event=>setDate(event.target.value)}/></label>
   <label>Κουρέας<select className="form-select" value={employeeId} onChange={event=>setEmployeeId(event.target.value)}><option value="all">Όλοι οι κουρείς</option>{employeeId!=='all'&&!employees.some(e=>e.id===employeeId)&&<option value={employeeId}>Επιλεγμένος κουρέας</option>}{employees.map(employee=><option key={employee.id} value={employee.id}>{employee.name}{employee.active?'':' (ανενεργός)'}</option>)}</select></label>
  </div>
  <div className="calendar-navigation" role="group" aria-label="Μετακίνηση ημερολογίου"><button className="secondary-button" disabled={!previous} onClick={()=>previous&&setDate(previous)}>{view==='month'?'Προηγούμενος μήνας':view==='week'?'Προηγούμενη εβδομάδα':'Προηγούμενη ημέρα'}</button><button className="secondary-button" onClick={()=>setDate(localDay(new Date().toISOString(),context.timezone))}>Σήμερα</button><button className="secondary-button" disabled={!next} onClick={()=>next&&setDate(next)}>{view==='month'?'Επόμενος μήνας':view==='week'?'Επόμενη εβδομάδα':'Επόμενη ημέρα'}</button></div>
  {days.length>0&&<h3 className="calendar-range">{view!=='day'?`${dayLabel(days[0])} — ${dayLabel(days[days.length-1])}`:dayLabel(date)}</h3>}
  {!days.length&&<p role="status">Επίλεξε ημερομηνία για να εμφανιστεί το ημερολόγιο.</p>}
  {loading?<p role="status">Φόρτωση ραντεβού…</p>:<div className={view==='month'?'calendar-month':view==='week'?'calendar-week':'calendar-day'} tabIndex={view==='week'?0:undefined} aria-label={view==='week'?'Εβδομαδιαίο ημερολόγιο ραντεβού':undefined}>{days.map(day=>{const daily=rows.filter(row=>localDay(row.startAt,context.timezone)<=day&&localDay(new Date(Date.parse(row.endAt)-1).toISOString(),context.timezone)>=day);return <section className="calendar-day-column" key={day} aria-label={dayLabel(day)}>{view!=='day'&&<><h3>{dayLabel(day)}</h3><button className="secondary-button" onClick={()=>{setDate(day);setView('day');}}>Προβολή ημέρας</button></>}<p className="field-hint">{daily.length} ραντεβού</p>{daily.length?<ul className="service-list appointment-list">{daily.map(appointment)}</ul>:<p className="calendar-empty">Δεν υπάρχουν ραντεβού για αυτή την ημέρα{employeeId!=='all'?' για τον επιλεγμένο κουρέα':''}.</p>}</section>;})}</div>}
  {error&&<p className="form-error" role="alert">{error}</p>}<button className="secondary-button" disabled={loading||!days.length} onClick={()=>refresh.current()}>Ανανέωση ημερολογίου</button>
  {notice&&<p className="form-success" role="status">{notice}</p>}
  {rescheduling&&<RescheduleForm key={rescheduling.id} booking={rescheduling} mode="owner" onSaved={updated=>{setRescheduling(null);booked(updated);setNotice('Το ραντεβού μεταφέρθηκε στη νέα ώρα.');}} onClose={()=>setRescheduling(null)}/>}
  <h2 className="manual-booking-heading">Νέο τηλεφωνικό ραντεβού ή προσέλευση</h2><BookingAvailability context={context} mode="admin" onBooked={booked}/>
 </section>;
}
