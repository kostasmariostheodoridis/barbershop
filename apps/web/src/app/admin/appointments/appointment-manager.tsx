"use client";
import {useEffect,useState} from 'react';
import {adminAppointmentSchema,type AdminAppointment,type BookingContext,type BookingConfirmation} from '@barbershop/contracts';
import BookingAvailability from '../../booking/booking-availability';
import RescheduleForm from '../../../components/reschedule-form';
export default function AppointmentManager({context}:{context:BookingContext}){
  const [rescheduling,setRescheduling]=useState<AdminAppointment|null>(null);const [notice,setNotice]=useState('');
  const [date,setDate]=useState(context.today);const [rows,setRows]=useState<AdminAppointment[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [pending,setPending]=useState('');const [revision,setRevision]=useState(0);
  useEffect(()=>{
    if(!date){setRows([]);setLoading(false);return;}let stopped=false;setLoading(true);setError('');
    const load=async()=>{try{const response=await fetch(`/api/admin/appointments?${new URLSearchParams({date})}`,{cache:'no-store'});if(response.status===401){window.location.assign('/admin/login');return;}if(!response.ok)throw new Error();const rows=adminAppointmentSchema.array().parse((await response.json()).appointments);if(!stopped)setRows(rows);}catch{if(!stopped)setError('Τα ραντεβού δεν φορτώθηκαν.');}finally{if(!stopped)setLoading(false);}};
    void load();const timer=setInterval(()=>{if(document.visibilityState==='visible')void load();},15000);return()=>{stopped=true;clearInterval(timer);};
  },[date,revision]);
  const time=(instant:string)=>new Intl.DateTimeFormat('el-GR',{timeZone:context.timezone,hour:'2-digit',minute:'2-digit'}).format(new Date(instant));
  async function cancel(row:AdminAppointment){if(!window.confirm(`Να ακυρωθεί το ραντεβού ${row.reference};`))return;setPending(row.id);setError('');try{const response=await fetch(`/api/admin/appointments/${row.id}/cancel`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!response.ok)throw new Error();setRevision(value=>value+1);}catch{setError('Η ακύρωση δεν επιβεβαιώθηκε. Ανανέωσε τη λίστα για έλεγχο.');}finally{setPending('');}}
  function booked(booking:BookingConfirmation){const parts=new Intl.DateTimeFormat('en',{timeZone:context.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(booking.startAt));const value=(type:string)=>parts.find(part=>part.type===type)!.value;setDate(`${value('year')}-${value('month')}-${value('day')}`);setRevision(value=>value+1);}
  return <section className="service-manager" aria-labelledby="appointments-heading"><h2 id="appointments-heading">Ραντεβού</h2><label htmlFor="calendar-date">Ημερομηνία ημερολογίου</label><input className="form-select" id="calendar-date" type="date" value={date} onChange={event=>setDate(event.target.value)}/>
    {loading?<p role="status">Φόρτωση ραντεβού…</p>:<ul className="service-list appointment-list">{rows.map(row=><li key={row.id}><div><h3>{time(row.startAt)}–{time(row.endAt)} · {row.customerName}</h3><p>{row.serviceName} · {row.employeeName}</p><p>{row.telephone} · {row.source==='online'?'Online':row.source==='telephone'?'Τηλεφωνικό':'Στο κατάστημα'}</p><p>{new Intl.NumberFormat('el-GR',{style:'currency',currency:'EUR'}).format(row.priceCents/100)} · {row.reference}</p><span className={row.status==='cancelled'?'status-inactive':'status-active'}>{{confirmed:'Επιβεβαιωμένο',cancelled:'Ακυρωμένο',completed:'Ολοκληρωμένο',no_show:'Δεν προσήλθε'}[row.status]}</span></div>{row.status==='confirmed'&&<div className="schedule-actions"><button className="secondary-button" type="button" disabled={Boolean(pending)} onClick={()=>{setRescheduling(row);setNotice('');}}>Αλλαγή ώρας</button><button className="secondary-button" disabled={Boolean(pending)} onClick={()=>cancel(row)}>{pending===row.id?'Ακύρωση…':'Ακύρωση'}</button></div>}</li>)}</ul>}
    {!loading&&!rows.length&&<p>Δεν υπάρχουν ραντεβού για αυτή την ημέρα.</p>}{error&&<p className="form-error" role="alert">{error}</p>}<button className="secondary-button" disabled={loading} onClick={()=>setRevision(value=>value+1)}>Ανανέωση ημερολογίου</button>
    {notice&&<p className="form-success" role="status">{notice}</p>}
    {rescheduling&&<RescheduleForm key={rescheduling.id} booking={rescheduling} mode="owner" onSaved={updated=>{setRescheduling(null);booked(updated);setNotice('Το ραντεβού μεταφέρθηκε στη νέα ώρα.');}} onClose={()=>setRescheduling(null)}/>}
    <h2 className="manual-booking-heading">Νέο τηλεφωνικό ραντεβού ή προσέλευση</h2><BookingAvailability context={context} mode="admin" onBooked={booked}/>
  </section>;
}
