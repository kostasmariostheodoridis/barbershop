"use client";
import { useEffect, useState } from 'react';
import { availabilitySchema, type BookingContext, type Availability } from '@barbershop/contracts';
export default function BookingAvailability({ context, initialService }: { context: BookingContext; initialService?: string }) {
  const [serviceId, setService] = useState(context.services.find(s => s.id === initialService)?.id ?? context.services[0]?.id ?? '');
  const [employeeId, setEmployee] = useState('any');
  const [date, setDate] = useState(context.today);
  const [slots, setSlots] = useState<Availability['slots']>([]);
  const [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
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
        const response = await fetch(`/api/public/availability?${query}`, { cache: 'no-store', signal: controller.signal });
        const data = await response.json();
        if (!response.ok) { if (!controller.signal.aborted) setError(typeof data.message === 'string' ? data.message : 'Οι διαθέσιμες ώρες δεν φορτώθηκαν.'); return; }
        const available = availabilitySchema.parse(data);
        if (!controller.signal.aborted) setSlots(available.slots);
      } catch (error) {
        if (!controller.signal.aborted) setError('Οι διαθέσιμες ώρες δεν φορτώθηκαν. Δοκίμασε ξανά.');
      } finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [serviceId, employeeId, date, revision]);
  if (!context.services.length) return <p role="status">Δεν υπάρχουν διαθέσιμες υπηρεσίες αυτή τη στιγμή.</p>;
  const selectedSlot = slots.find(slot => slot.startAt === selected);
  const price = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' });
  return <section className="booking-form" aria-label="Επιλογή διαθέσιμης ώρας">
    <label htmlFor="booking-service">Υπηρεσία</label><select id="booking-service" value={serviceId} onChange={event => { setService(event.target.value); setEmployee('any'); }}>{context.services.map(service => <option key={service.id} value={service.id}>{service.name} — {service.durationMinutes} λεπτά — {price.format(service.priceCents / 100)}</option>)}</select>
    <label htmlFor="booking-employee">Κουρέας</label><select id="booking-employee" value={employeeId} onChange={event => setEmployee(event.target.value)}><option value="any">Οποιοσδήποτε διαθέσιμος</option>{employees.map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select>
    <label htmlFor="booking-date">Ημερομηνία</label><input id="booking-date" type="date" value={date} min={context.today} max={context.lastDate} onChange={event => setDate(event.target.value)} />
    <label htmlFor="booking-time">Διαθέσιμη ώρα έναρξης</label><select id="booking-time" value={selected} disabled={loading || !slots.length || Boolean(error)} onChange={event => setSelected(event.target.value)}><option value="">{loading ? 'Αναζήτηση διαθέσιμων ωρών…' : slots.length ? 'Επίλεξε διαθέσιμη ώρα' : 'Δεν υπάρχουν διαθέσιμες ώρες'}</option>{slots.map(slot => <option key={slot.startAt} value={slot.startAt}>{slot.label}{slots.some(other => other.startAt !== slot.startAt && other.label === slot.label) ? ` (UTC${slot.utcOffset})` : ''}</option>)}</select>
    {loading && <p role="status">Ελέγχουμε τη διαθεσιμότητα…</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {!loading && !error && !slots.length && <p role="status">Δεν βρέθηκαν ώρες για αυτή την επιλογή. Δοκίμασε άλλη ημερομηνία ή κουρέα.</p>}
    <button className="secondary-button" disabled={loading} type="button" onClick={() => setRevision(value => value + 1)}>Ανανέωση διαθέσιμων ωρών</button>
    {selectedSlot && <div className="booking-summary" role="status"><strong>{service?.name} · {selectedSlot.label} · {service?.durationMinutes} λεπτά</strong><p>Η επιλογή ώρας δεν δημιουργεί ακόμη κράτηση.</p></div>}
    <p className="field-hint">Οι ώρες εμφανίζονται στη ζώνη {context.timezone}. Απαιτούνται τουλάχιστον {context.policy.minimumNoticeMinutes} λεπτά πριν από την έναρξη.</p>
    <p className="field-hint">Δοκιμαστική προεπισκόπηση διαθεσιμότητας. Η επιβεβαίωση ραντεβού θα ενεργοποιηθεί σε επόμενο βήμα.</p>
  </section>;
}
