"use client";
import { useEffect, useRef, useState } from 'react';
import { availabilitySchema, bookingConfirmationSchema, bookingInputSchema, type BookingConfirmation, type BookingContext, type Availability } from '@barbershop/contracts';
import BookingReceipt from '../../components/booking-receipt';
export default function BookingAvailability({ context, initialService, mode = 'online', onBooked }: { context: BookingContext; initialService?: string; mode?: 'online' | 'admin'; onBooked?: (booking: BookingConfirmation) => void }) {
  const [serviceId, setService] = useState(context.services.find(s => s.id === initialService)?.id ?? context.services[0]?.id ?? '');
  const [employeeId, setEmployee] = useState('any');
  const [date, setDate] = useState(context.today);
  const [slots, setSlots] = useState<Availability['slots']>([]);
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [customerName,setName]=useState('');const [telephone,setTelephone]=useState('');const [email,setEmail]=useState('');
  const [source,setSource]=useState<'telephone'|'walk_in'>('telephone');const [pending,setPending]=useState(false);const [uncertain,setUncertain]=useState(false);
  const [bookingError,setBookingError]=useState('');
  const [confirmation,setConfirmation]=useState<BookingConfirmation|null>(null);const attempt=useRef<string|null>(null);
  const locked=pending||uncertain;
  const service = context.services.find(s => s.id === serviceId);
  const employees = context.employees.filter(employee => employee.serviceIds.includes(serviceId));
  useEffect(() => {
    const controller = new AbortController();
    setSelected(''); setSlots([]); setError('');
    if (!serviceId || !date) { setLoading(false); return () => controller.abort(); }
    setLoading(true);
    const query = new URLSearchParams({ serviceId, employeeId, date });
    void (async () => {
      try {
        const response = await fetch(`${mode === 'admin' ? '/api/admin/availability' : '/api/public/availability'}?${query}`, { cache: 'no-store', signal: controller.signal });
        const data = await response.json();
        if (!response.ok) { if (!controller.signal.aborted) setError(typeof data.message === 'string' ? data.message : 'Οι διαθέσιμες ώρες δεν φορτώθηκαν.'); return; }
        const available = availabilitySchema.parse(data);
        if (!controller.signal.aborted) setSlots(available.slots);
      } catch (error) {
        if (!controller.signal.aborted) setError('Οι διαθέσιμες ώρες δεν φορτώθηκαν. Δοκίμασε ξανά.');
      } finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [serviceId, employeeId, date, revision, mode]);
  async function submit(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();setBookingError('');
    if(!service||!selected)return;
    if(!attempt.current)attempt.current=crypto.randomUUID();
    const parsed=bookingInputSchema.safeParse({requestId:attempt.current,serviceId,employeeId,startAt:selected,expectedPriceCents:service.priceCents,expectedDurationMinutes:service.durationMinutes,customerName,telephone,email});
    if(!parsed.success){setBookingError('Έλεγξε το όνομα, το τηλέφωνο και το email.');return;}
    setPending(true);
    try {
      const response=await fetch(mode==='admin'?'/api/admin/appointments':'/api/public/bookings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(mode==='admin'?{...parsed.data,source}:parsed.data)});
      const data=await response.json();
      if(!response.ok){
        setBookingError(data.message??'Δεν επιβεβαιώθηκε η κράτηση.');
        if(response.status>=500||response.status===429){setUncertain(true);return;}
        setUncertain(false);attempt.current=null;
        if(response.status===401&&mode==='admin'){window.location.assign('/admin/login');return;}
        if(response.status===409)setRevision(value=>value+1);
        return;
      }
      const confirmed=bookingConfirmationSchema.parse(data);setConfirmation(confirmed);setUncertain(false);onBooked?.(confirmed);
    }catch{setUncertain(true);setBookingError('Η απάντηση δεν έφτασε. Πάτησε Επανάληψη επιβεβαίωσης για να ελέγξουμε την ίδια κράτηση χωρίς δεύτερη υποβολή.');}
    finally{setPending(false);}
  }
  if(confirmation)return <BookingReceipt booking={confirmation} onNew={()=>{setConfirmation(null);attempt.current=null;setName('');setTelephone('');setEmail('');setError('');setBookingError('');setRevision(value=>value+1);}}/>;
  if (!context.services.length) return <p role="status">Δεν υπάρχουν διαθέσιμες υπηρεσίες αυτή τη στιγμή.</p>;
  const selectedSlot = slots.find(slot => slot.startAt === selected);
  const price = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' });
  return <section className="booking-form" aria-label="Επιλογή διαθέσιμης ώρας">
    <label htmlFor="booking-service">Υπηρεσία</label><select id="booking-service" disabled={locked} value={serviceId} onChange={event => { setService(event.target.value); setEmployee('any'); }}>{context.services.map(service => <option key={service.id} value={service.id}>{service.name} — {service.durationMinutes} λεπτά — {price.format(service.priceCents / 100)}</option>)}</select>
    <label htmlFor="booking-employee">Κουρέας</label><select id="booking-employee" disabled={locked} value={employeeId} onChange={event => setEmployee(event.target.value)}><option value="any">Οποιοσδήποτε διαθέσιμος</option>{employees.map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select>
    <label htmlFor="booking-date">Ημερομηνία</label><input id="booking-date" disabled={locked} type="date" value={date} min={context.today} max={context.lastDate} onChange={event => setDate(event.target.value)} />
    <label htmlFor="booking-time">Διαθέσιμη ώρα έναρξης</label><select id="booking-time" value={selected} disabled={locked || loading || !slots.length} onChange={event => setSelected(event.target.value)}><option value="">{loading ? 'Αναζήτηση διαθέσιμων ωρών…' : slots.length ? 'Επίλεξε διαθέσιμη ώρα' : 'Δεν υπάρχουν διαθέσιμες ώρες'}</option>{slots.map(slot => <option key={slot.startAt} value={slot.startAt}>{slot.label}{slots.some(other => other.startAt !== slot.startAt && other.label === slot.label) ? ` (UTC${slot.utcOffset})` : ''}</option>)}</select>
    {loading && <p role="status">Ελέγχουμε τη διαθεσιμότητα…</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {!loading && !error && !slots.length && <p role="status">Δεν βρέθηκαν ώρες για αυτή την επιλογή. Δοκίμασε άλλη ημερομηνία ή κουρέα.</p>}
    <button className="secondary-button" disabled={locked || loading} type="button" onClick={() => setRevision(value => value + 1)}>Ανανέωση διαθέσιμων ωρών</button>
    {bookingError && <p className="form-error" role="alert">{bookingError}{bookingError.includes('υπηρεσίας')&&<> <a href={mode==='admin'?'/admin/appointments':`/booking?service=${serviceId}`}>Ανανέωση σελίδας</a></>}</p>}
    {selectedSlot && <form className="customer-booking-form" onSubmit={submit}><div className="booking-summary"><strong>{service?.name} · {selectedSlot.label} · {service?.durationMinutes} λεπτά</strong><p>{service&&price.format(service.priceCents/100)} · Πληρωμή στο κουρείο</p></div>
      <fieldset disabled={locked}><legend>Στοιχεία πελάτη</legend>
        <label htmlFor="customer-name">Ονοματεπώνυμο</label><input id="customer-name" autoComplete="name" minLength={2} maxLength={120} value={customerName} onChange={event=>setName(event.target.value)} required/>
        <label htmlFor="customer-phone">Τηλέφωνο</label><input id="customer-phone" type="tel" autoComplete="tel" maxLength={30} value={telephone} onChange={event=>setTelephone(event.target.value)} required/>
        <label htmlFor="customer-email">Email (προαιρετικό)</label><input aria-describedby="customer-email-hint" id="customer-email" type="email" autoComplete="email" maxLength={254} value={email} onChange={event=>setEmail(event.target.value)}/><p id="customer-email-hint" className="field-hint">Για ενημερώσεις επιβεβαίωσης, αλλαγής και ακύρωσης. Στο demo τα email εμφανίζονται μόνο στο δοκιμαστικό γραμματοκιβώτιο.</p>
        {mode==='admin'&&<><label htmlFor="booking-source">Τρόπος καταχώρισης</label><select id="booking-source" value={source} onChange={event=>setSource(event.target.value as typeof source)}><option value="telephone">Τηλεφωνικό ραντεβού</option><option value="walk_in">Προσέλευση στο κατάστημα</option></select></>}
      </fieldset>
      <p className="field-hint">Τα στοιχεία χρησιμοποιούνται για την εξυπηρέτηση του ραντεβού. Ακύρωση από τον ιδιωτικό σύνδεσμο επιτρέπεται έως {context.policy.cancellationNoticeMinutes??120} λεπτά πριν από την έναρξη.</p>
      <button className="button" type="submit" disabled={pending}>{pending?'Επιβεβαίωση…':uncertain?'Επανάληψη επιβεβαίωσης':'Επιβεβαίωση ραντεβού'}</button>
    </form>}
    <p className="field-hint">Οι ώρες εμφανίζονται στη ζώνη {context.timezone}. Απαιτούνται τουλάχιστον {mode==='admin'?0:context.policy.minimumNoticeMinutes} λεπτά πριν από την έναρξη.</p>

  </section>;
}
