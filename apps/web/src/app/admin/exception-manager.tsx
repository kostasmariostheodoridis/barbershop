"use client";
import { useEffect, useState, type FormEvent } from 'react';
import { calendarExceptionSchema, exceptionInputSchema, adminEmployeeSchema, type CalendarException, type AdminEmployee } from '@barbershop/contracts';
import TimeSelect from '../../components/time-select';
const kinds = { holiday: 'Αργία', leave: 'Άδεια', closure: 'Έκτακτο κλείσιμο' };
const date = (value: string) => value.split('-').reverse().join('/');
const time = (value: number | null) => value === null ? '' : `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
const minute = (value: string) => value === '24:00' ? 1440 : /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : -1;
const blank = { target: 'business', kind: 'closure' as 'holiday' | 'leave' | 'closure', startDate: '', endDate: '', allDay: true, start: '09:00', end: '18:00', reason: '', active: true };
export default function ExceptionManager() {
  const [entries, setEntries] = useState<CalendarException[]>([]);
  const [employees, setEmployees] = useState<AdminEmployee[]>([]);
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<CalendarException | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  function load() {
    return Promise.all([fetch('/api/admin/exceptions', { cache: 'no-store' }), fetch('/api/admin/employees', { cache: 'no-store' })]).then(async ([response, people]) => {
      if (response.status === 401 || people.status === 401) { window.location.assign('/admin/login'); return; }
      if (!response.ok || !people.ok) throw new Error('Load failed');
      setEntries(calendarExceptionSchema.array().parse((await response.json()).exceptions));
      setEmployees(adminEmployeeSchema.array().parse((await people.json()).employees));
    }).catch(() => { setError('Οι εξαιρέσεις δεν φορτώθηκαν. Δοκίμασε ξανά.'); })
      .finally(() => setLoading(false));
  }
  function reload() {
    setLoading(true);
    return load();
  }
  useEffect(() => { void load(); }, []);
  function edit(entry: CalendarException) {
    setEditing(entry); setForm({ target: entry.target, kind: entry.kind, startDate: entry.startDate, endDate: entry.endDate, allDay: entry.allDay, start: time(entry.startMinute) || '09:00', end: time(entry.endMinute) || '18:00', reason: entry.reason, active: entry.active });
    setError(''); setNotice(''); document.getElementById('exception-target')?.focus();
  }
  function reset() { setEditing(null); setForm(blank); setError(''); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('');
    const input = exceptionInputSchema.safeParse({ target: form.target, kind: form.kind, startDate: form.startDate, endDate: form.endDate, allDay: form.allDay, startMinute: form.allDay ? null : minute(form.start), endMinute: form.allDay ? null : minute(form.end), reason: form.reason, active: form.active });
    if (!input.success) { setError('Έλεγξε τις ημερομηνίες και τις ώρες. Η άδεια αφορά εργαζόμενο· οι συγκεκριμένες ώρες αφορούν μόνο μία ημέρα.'); return; }
    if (editing?.active && !form.active && !window.confirm('Να ακυρωθεί αυτή η εξαίρεση; Το βασικό εβδομαδιαίο πρόγραμμα δεν αλλάζει.')) return;
    setPending(true);
    try {
      const response = await fetch(editing ? `/api/admin/exceptions/${editing.id}` : '/api/admin/exceptions', {
        method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editing ? { ...input.data, version: editing.version } : input.data),
      });
      if (response.status === 401) { window.location.assign('/admin/login'); return; }
      const result = await response.json();
      if (!response.ok) { setError(result.message ?? 'Η αποθήκευση απέτυχε.'); if (response.status === 409) await reload(); return; }
      reset(); await reload(); setNotice('Η εξαίρεση αποθηκεύτηκε. Το βασικό εβδομαδιαίο πρόγραμμα παραμένει ίδιο.');
    } catch { setError('Η αποθήκευση δεν επιβεβαιώθηκε. Ανανέωσε τη λίστα πριν δοκιμάσεις ξανά.'); }
    finally { setPending(false); }
  }
  const options = <><option value="business">Ολόκληρο το κουρείο</option>{employees.map(employee => <option key={employee.id} value={employee.id}>{employee.name}{!employee.active ? ' (ανενεργός)' : ''}</option>)}</>;
  return <section className="service-manager" aria-labelledby="exceptions-heading"><h2 id="exceptions-heading">Αργίες, άδειες &amp; κλεισίματα</h2>
    <p>Καταχώρισε τις ημερομηνίες που εξαιρούνται από το κανονικό πρόγραμμα, για όλο το κουρείο ή έναν συγκεκριμένο εργαζόμενο. Οι εξαιρέσεις δεν αλλάζουν τα αποθηκευμένα βασικά ωράρια και δεν ακυρώνουν υπάρχοντα ραντεβού. Έλεγξε και την καρτέλα Ραντεβού.</p>
    <div className="manager-grid"><div>
      <label className="filter-label" htmlFor="exception-filter">Προβολή εξαιρέσεων</label><select id="exception-filter" className="form-select" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Όλες οι εξαιρέσεις</option>{options}</select>
      {loading ? <p role="status">Φόρτωση εξαιρέσεων…</p> : entries.filter(entry => filter === 'all' || entry.target === filter).length ? <ul className="service-list exception-list">{entries.filter(entry => filter === 'all' || entry.target === filter).map(entry => <li key={entry.id}><div><h3>{kinds[entry.kind]} — {entry.target === 'business' ? 'Κουρείο' : entry.targetName}</h3><p>{date(entry.startDate)}{entry.startDate !== entry.endDate && ` έως ${date(entry.endDate)} (και οι δύο ημέρες)`}</p><p>{entry.allDay ? 'Ολόκληρη ημέρα' : `${time(entry.startMinute)}–${time(entry.endMinute)}`}</p>{entry.reason && <p>{entry.reason}</p>}<span className={entry.active ? 'status-active' : 'status-inactive'}>{entry.active ? 'Ενεργή' : 'Ακυρωμένη'}</span></div><button className="secondary-button" type="button" disabled={pending} onClick={() => edit(entry)} aria-label={`Επεξεργασία εξαίρεσης ${entry.targetName} ${entry.startDate}`}>Επεξεργασία</button></li>)}</ul> : <p>Δεν υπάρχουν καταχωρισμένες εξαιρέσεις για αυτή την επιλογή.</p>}
      <button className="secondary-button" type="button" disabled={pending || loading} onClick={() => { setError(''); void reload(); }}>Ανανέωση λίστας</button>
    </div><form className="auth-form service-form" onSubmit={save}><h3>{editing ? 'Επεξεργασία εξαίρεσης' : 'Νέα εξαίρεση'}</h3>
      <label htmlFor="exception-target">Αφορά</label><select id="exception-target" className="form-select" value={form.target} disabled={pending || loading} onChange={event => setForm({ ...form, target: event.target.value, kind: form.kind === 'closure' ? 'closure' : event.target.value === 'business' ? 'holiday' : 'leave' })}>{options}</select>
      <label htmlFor="exception-kind">Είδος</label><select id="exception-kind" className="form-select" value={form.kind} disabled={pending} onChange={event => setForm({ ...form, kind: event.target.value as typeof form.kind })}>{form.target === 'business' ? <option value="holiday">Αργία</option> : <option value="leave">Άδεια</option>}<option value="closure">Έκτακτο κλείσιμο</option></select>
      <label htmlFor="exception-start">Από ημερομηνία</label><input id="exception-start" type="date" value={form.startDate} disabled={pending} required onChange={event => setForm({ ...form, startDate: event.target.value, endDate: !form.allDay || !form.endDate || form.endDate === form.startDate ? event.target.value : form.endDate })} />
      <label htmlFor="exception-end">Έως ημερομηνία (συμπεριλαμβάνεται)</label><input id="exception-end" type="date" value={form.endDate} min={form.startDate} disabled={pending || !form.allDay} required onChange={event => setForm({ ...form, endDate: event.target.value })} />
      <label className="checkbox-label"><input type="checkbox" checked={form.allDay} disabled={pending} onChange={event => setForm({ ...form, allDay: event.target.checked, endDate: event.target.checked ? form.endDate : form.startDate })} />Ολόκληρη ημέρα / ημέρες</label>
      {!form.allDay && <><p className="field-hint">Οι συγκεκριμένες ώρες αφορούν μία ημέρα, στην τοπική ζώνη ώρας του κουρείου.</p><label htmlFor="exception-from">Από ώρα (ΩΩ:ΛΛ)</label><TimeSelect id="exception-from" label="Από ώρα" value={form.start} disabled={pending} onChange={value => setForm({ ...form, start: value })} /><label htmlFor="exception-until">Έως ώρα (ΩΩ:ΛΛ)</label><TimeSelect id="exception-until" label="Έως ώρα" value={form.end} minimum={minute(form.start) + 1} maximum={1440} disabled={pending} onChange={value => setForm({ ...form, end: value })} /></>}
      <label htmlFor="exception-reason">Σημείωση (προαιρετική)</label><input id="exception-reason" maxLength={200} value={form.reason} disabled={pending} onChange={event => setForm({ ...form, reason: event.target.value })} />
      <label className="checkbox-label"><input type="checkbox" checked={form.active} disabled={pending} onChange={event => setForm({ ...form, active: event.target.checked })} />Ενεργή εξαίρεση</label>
      {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
      <button className="button" type="submit" disabled={pending || loading}>{pending ? 'Αποθήκευση…' : editing ? 'Αποθήκευση αλλαγών' : 'Αποθήκευση εξαίρεσης'}</button>
      {editing && <button className="secondary-button" type="button" disabled={pending} onClick={reset}>Ακύρωση επεξεργασίας</button>}
    </form></div>
  </section>;
}
