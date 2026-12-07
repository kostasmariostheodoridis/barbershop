"use client";
import {useEffect,useState} from 'react';
import {bookingConfirmationSchema,type BookingConfirmation} from '@barbershop/contracts';
import BookingReceipt from '../../../components/booking-receipt';
import RescheduleForm from '../../../components/reschedule-form';
export default function ManageBooking(){
  const [editing,setEditing]=useState(false);const [notice,setNotice]=useState('');
  const [booking,setBooking]=useState<BookingConfirmation|null>(null);const [token,setToken]=useState('');const [error,setError]=useState('');const [pending,setPending]=useState(false);
  useEffect(()=>{
    const token=new URLSearchParams(window.location.hash.slice(1)).get('token')??'';if(!/^[a-f0-9]{64}$/.test(token)){setError('Ο σύνδεσμος δεν είναι έγκυρος.');return;}setToken(token);
    const controller=new AbortController();void(async()=>{try{const response=await fetch('/api/public/appointment',{headers:{Authorization:`Bearer ${token}`},cache:'no-store',signal:controller.signal});if(!response.ok)throw new Error();setBooking(bookingConfirmationSchema.parse(await response.json()));}catch{if(!controller.signal.aborted)setError('Το ραντεβού δεν φορτώθηκε ή ο σύνδεσμος δεν είναι έγκυρος.');}})();return()=>controller.abort();
  },[]);
  async function cancel(){if(!window.confirm('Να ακυρωθεί το ραντεβού; Η ώρα θα ελευθερωθεί για άλλον πελάτη.'))return;setPending(true);setError('');try{const response=await fetch('/api/public/appointment/cancel',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:'{}'});const result=await response.json();if(!response.ok){setError(result.message??'Η ακύρωση απέτυχε.');return;}setBooking(bookingConfirmationSchema.parse(result));setNotice('');}catch{setError('Η ακύρωση δεν επιβεβαιώθηκε. Ανανέωσε τη σελίδα για έλεγχο.');}finally{setPending(false);}}
  return <>{!booking&&!error&&<p role="status">Φόρτωση ραντεβού…</p>}{booking&&<><BookingReceipt booking={booking} showManage={false}/>{notice&&<p className="form-success" role="status">{notice}</p>}{booking.canReschedule&&!editing&&<button className="button" type="button" disabled={pending} onClick={()=>{setEditing(true);setNotice('');setError('');}}>Αλλαγή ημέρας ή ώρας</button>}{editing&&<RescheduleForm booking={booking} token={token} onSaved={updated=>{setBooking(updated);setEditing(false);setNotice('Το ραντεβού μεταφέρθηκε. Ο ιδιωτικός σύνδεσμος παραμένει ο ίδιος.');}} onClose={()=>setEditing(false)}/>} {!editing&&booking.canCancel?<button className="secondary-button" type="button" disabled={pending} onClick={cancel}>{pending?'Ακύρωση…':'Ακύρωση ραντεβού'}</button>:!editing&&booking.status==='confirmed'&&<p>Για ακύρωση τόσο κοντά στην ώρα του ραντεβού, επικοινώνησε με το κουρείο.</p>}</>}{error&&<p className="form-error" role="alert">{error}</p>}</>;
}
