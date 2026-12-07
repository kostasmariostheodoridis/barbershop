"use client";
import { useEffect, useState, type FormEvent } from 'react';
import { schedulesSchema, scheduleInputSchema, type WeeklySchedule, type SchedulePeriod } from '@barbershop/contracts';
import TimeSelect from '../../components/time-select';
const days = ['Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο', 'Κυριακή'];
type Draft = { key: string; weekday: number; kind: 'work' | 'break'; start: string; end: string };
const time = (value: number) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
const minute = (value: string) => value === '24:00' ? 1440 : /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : -1;
const drafts = (periods: SchedulePeriod[]): Draft[] => periods.map((p, i) => ({ key: `loaded-${i}`, weekday: p.weekday, kind: p.kind, start: time(p.startMinute), end: time(p.endMinute) }));
export default function ScheduleManager() {
  const [schedules, setSchedules] = useState<WeeklySchedule[]>([]);
  const [timezone, setTimezone] = useState('');
  const [target, setTarget] = useState('business');
  const [version, setVersion] = useState(1);
  const [rows, setRows] = useState<Draft[]>([]);
  const [baseline, setBaseline] = useState('[]');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const dirty = JSON.stringify(rows) !== baseline;
  const selectedSchedule = schedules.find(schedule => schedule.target === target);
  const selectedName = target === 'business' ? 'Κουρείο' : selectedSchedule?.name ?? 'Εργαζόμενος';
  function select(schedule: WeeklySchedule) {
    const draft = drafts(schedule.periods);
    setTarget(schedule.target); setVersion(schedule.version); setRows(draft); setBaseline(JSON.stringify(draft));
  }
  function load(selected: string) {
    return fetch('/api/admin/schedules', { cache: 'no-store' }).then(async (response) => {
      if (response.status === 401) { window.location.assign('/admin/login'); return; }
      if (!response.ok) throw new Error('Load failed');
      const data = schedulesSchema.parse(await response.json());
      setSchedules(data.schedules); setTimezone(data.timezone);
      const schedule = data.schedules.find(s => s.target === selected) ?? data.schedules[0];
      if (schedule) select(schedule);
    }).catch(() => { setError('Τα ωράρια δεν φορτώθηκαν. Δοκίμασε ξανά.'); })
      .finally(() => setLoading(false));
  }
  function reload(selected: string) {
    setLoading(true);
    return load(selected);
  }
  useEffect(() => { void load('business'); }, []);
  function switchTarget(next: string) {
    if (dirty && !window.confirm('Υπάρχουν μη αποθηκευμένες αλλαγές. Να αλλάξει το ωράριο χωρίς αποθήκευση;')) return;
    const schedule = schedules.find(s => s.target === next); if (schedule) select(schedule);
    setError(''); setNotice('');
  }
  function add(weekday: number, kind: 'work' | 'break') {
    const work = rows.find(row => row.weekday === weekday && row.kind === 'work');
    const start = kind === 'work' ? 540 : work ? Math.max(minute(work.start), Math.min(780, minute(work.end) - 5)) : 780;
    const end = kind === 'work' ? 1080 : work ? Math.min(start + 30, minute(work.end)) : 810;
    setRows(previous => [...previous, { key: crypto.randomUUID(), weekday, kind, start: time(start), end: time(end) }]);
    setNotice('');
  }
  function change(key: string, field: 'start' | 'end', value: string) {
    setRows(previous => previous.map(row => row.key === key ? { ...row, [field]: value } : row)); setNotice('');
  }
  function example() {
    if (rows.length && !window.confirm('Να αντικατασταθούν οι ώρες της φόρμας με ενδεικτικό ωράριο; Η αλλαγή θα αποθηκευτεί μόνο αν πατήσεις Αποθήκευση.')) return;
    const periods: SchedulePeriod[] = Array.from({ length: 6 }, (_, index) => ({ weekday: index + 1, kind: 'work', startMinute: 540, endMinute: index === 5 ? 900 : 1080 }));
    if (target !== 'business') for (let day = 1; day <= 5; day++) periods.push({ weekday: day, kind: 'break', startMinute: 780, endMinute: 810 });
    setRows(drafts(periods)); setError(''); setNotice('Το ενδεικτικό ωράριο φορτώθηκε στη φόρμα. Έλεγξέ το και πάτησε Αποθήκευση.');
  }
  function copyBusiness() {
    const business = schedules.find(schedule => schedule.target === 'business');
    if (!business?.configured) { setError('Αποθήκευσε πρώτα το βασικό πρόγραμμα του κουρείου.'); return; }
    if ((rows.length || selectedSchedule?.configured) && !window.confirm('Να αντικατασταθούν οι ώρες της φόρμας με το αποθηκευμένο ωράριο του κουρείου; Η αλλαγή θα ισχύσει μόνο όταν πατήσεις Αποθήκευση.')) return;
    setRows(drafts(business.periods)); setError('');
    setNotice(`Το ωράριο του κουρείου αντιγράφηκε στη φόρμα για: ${selectedName}. Πάτησε Αποθήκευση για να γίνει το δικό του βασικό πρόγραμμα.`);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('');
    const input = scheduleInputSchema.safeParse({ version, periods: rows.map(row => ({ weekday: row.weekday, kind: row.kind, startMinute: minute(row.start), endMinute: minute(row.end) })) });
    if (!input.success) { setError('Έλεγξε τις επιλεγμένες ώρες: η λήξη μετά την έναρξη, χωρίς επικαλύψεις, και κάθε διάλειμμα μέσα σε μία βάρδια.'); return; }
    if (!rows.some(row => row.kind === 'work') && !window.confirm('Το εβδομαδιαίο ωράριο είναι εντελώς κλειστό. Να αποθηκευτεί;')) return;
    setPending(true);
    try {
      const response = await fetch(`/api/admin/schedules/${target}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input.data) });
      if (response.status === 401) { window.location.assign('/admin/login'); return; }
      const data = await response.json();
      if (!response.ok) { setError(data.message ?? 'Η αποθήκευση απέτυχε.'); return; }
      await reload(target); setNotice(`Αποθηκεύτηκε το βασικό πρόγραμμα για: ${selectedName}. Θα φορτώνεται κάθε φορά που επιλέγεις το ίδιο όνομα.`);
    } catch { setError('Η αποθήκευση δεν επιβεβαιώθηκε. Φόρτωσε το αποθηκευμένο ωράριο πριν δοκιμάσεις ξανά.'); }
    finally { setPending(false); }
  }
  return <section className="service-manager" aria-labelledby="schedule-heading">
    <h2 id="schedule-heading">Βασικά εβδομαδιαία προγράμματα</h2>
    <p>Όρισε πρώτα το ωράριο του κουρείου και μετά κάθε εργαζομένου. Η διαθεσιμότητα περιορίζεται στις κοινές ώρες τους και εξαιρεί τα διαλείμματα.</p>
    <p className="field-hint">Ζώνη ώρας: {timezone || 'Φόρτωση…'}. Ημέρα χωρίς βάρδια σημαίνει κλειστά ή ημέρα ανάπαυσης. Για εργασία μετά τα μεσάνυχτα χρησιμοποίησε δύο ημέρες.</p>
    {loading && <p role="status">Φόρτωση ωραρίων…</p>}
    {!loading && schedules.some(schedule => schedule.target !== 'business' && schedule.active && !schedule.configured) && <p className="form-error" role="status">Δεν έχει αποθηκευτεί ωράριο για: {schedules.filter(schedule => schedule.target !== 'business' && schedule.active && !schedule.configured).map(schedule => schedule.name).join(', ')}. Επίλεξε κάθε εργαζόμενο, χρησιμοποίησε Αντιγραφή ωραρίου κουρείου και πάτησε Αποθήκευση, ώστε να εμφανιστούν διαθέσιμες ώρες.</p>}
    <form onSubmit={save} className="schedule-editor">
      <label htmlFor="schedule-target">Ποιανού το ωράριο θέλεις να αλλάξεις;</label>
      <select id="schedule-target" value={target} onChange={event => switchTarget(event.target.value)} disabled={pending || loading}>{schedules.map(schedule => <option key={schedule.target} value={schedule.target}>{schedule.target === 'business' ? `Κουρείο — ${schedule.name}` : `${schedule.name}${!schedule.active ? ' (ανενεργός)' : ''}`}</option>)}</select>
      <div className="schedule-identity"><h3>Βασικό πρόγραμμα: {selectedName}</h3><p>{selectedSchedule?.configured ? 'Υπάρχει αποθηκευμένο βασικό πρόγραμμα. Φορτώνεται αυτόματα για αυτό το όνομα και ισχύει κάθε εβδομάδα μέχρι να το αλλάξεις.' : 'Δεν έχει αποθηκευτεί ακόμη βασικό πρόγραμμα για αυτό το όνομα. Συμπλήρωσε τις ώρες και πάτησε Αποθήκευση.'}</p><p>Για άδεια ή κλείσιμο σε συγκεκριμένη ημερομηνία χρησιμοποίησε την καρτέλα <a href="/admin/exceptions">Αργίες &amp; άδειες</a>. Το βασικό πρόγραμμα θα διατηρηθεί.</p></div>
      <div className="schedule-actions">{target !== 'business' && <button type="button" className="secondary-button" disabled={pending || loading || !schedules.find(schedule => schedule.target === 'business')?.configured} onClick={copyBusiness}>Αντιγραφή ωραρίου κουρείου</button>}<button type="button" className="secondary-button" disabled={pending || loading} onClick={example}>Χρήση ενδεικτικού ωραρίου</button><button type="button" className="secondary-button" disabled={pending || loading} onClick={() => { if (!dirty || window.confirm('Να φορτωθεί το αποθηκευμένο ωράριο και να απορριφθούν οι αλλαγές της φόρμας;')) { setError(''); setNotice(''); void reload(target); } }}>Φόρτωση αποθηκευμένου ωραρίου</button></div>
      <div className="weekly-grid">{days.map((day, index) => {
        const weekday = index + 1; const entries = rows.filter(row => row.weekday === weekday);
        return <fieldset key={day} className="day-schedule" disabled={pending || loading}><legend>{day}</legend>
          {!entries.some(row => row.kind === 'work') && <p className="field-hint">{target === 'business' ? 'Κλειστά' : 'Ημέρα ανάπαυσης'}</p>}
          {entries.map(row => <div className="schedule-period" key={row.key}><span className={row.kind === 'work' ? 'status-active' : 'status-inactive'}>{row.kind === 'work' ? 'Βάρδια' : 'Διάλειμμα'}</span><label>Από<TimeSelect label={`${day} ${row.kind === 'work' ? 'βάρδια' : 'διάλειμμα'} έναρξη`} value={row.start} onChange={value => change(row.key, 'start', value)} windows={row.kind === 'break' ? entries.filter(entry => entry.kind === 'work').map(work => ({ start: minute(work.start), end: minute(work.end) - 1 })) : undefined} /></label><label>Έως<TimeSelect label={`${day} ${row.kind === 'work' ? 'βάρδια' : 'διάλειμμα'} λήξη`} value={row.end} minimum={minute(row.start) + 1} maximum={1440} onChange={value => change(row.key, 'end', value)} windows={row.kind === 'break' ? entries.filter(entry => entry.kind === 'work' && minute(entry.start) <= minute(row.start) && minute(entry.end) > minute(row.start)).map(work => ({ start: minute(row.start) + 1, end: minute(work.end) })) : undefined} /></label><button type="button" className="secondary-button" aria-label={`Αφαίρεση ${row.kind === 'work' ? 'βάρδιας' : 'διαλείμματος'} ${day}`} onClick={() => setRows(previous => previous.filter(value => value.key !== row.key))}>Αφαίρεση</button></div>)}
          <div className="schedule-actions"><button type="button" className="secondary-button" disabled={rows.length >= 56} onClick={() => add(weekday, 'work')}>+ Βάρδια</button><button type="button" className="secondary-button" disabled={rows.length >= 56 || !entries.some(entry => entry.kind === 'work')} onClick={() => add(weekday, 'break')}>+ Διάλειμμα</button></div>
        </fieldset>;
      })}</div>
      {error && <p role="alert" className="form-error">{error}</p>}{notice && <p role="status" className="form-success">{notice}</p>}
      {dirty && <p className="field-hint">Υπάρχουν μη αποθηκευμένες αλλαγές.</p>}
      <button className="button" disabled={pending || loading || !schedules.length} type="submit">{pending ? 'Αποθήκευση…' : `Αποθήκευση για: ${selectedName}`}</button>
    </form>
  </section>;
}
