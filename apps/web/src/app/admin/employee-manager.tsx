"use client";
import { useEffect, useState, type FormEvent } from 'react';
import { adminEmployeeSchema, adminServiceSchema, employeeInputSchema, type AdminEmployee, type AdminService } from '@barbershop/contracts';
const blank = { name: '', active: true, serviceIds: [] as string[] };
export default function EmployeeManager() {
  const [employees, setEmployees] = useState<AdminEmployee[]>([]);
  const [services, setServices] = useState<AdminService[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [editing, setEditing] = useState<AdminEmployee | null>(null);
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  function load() {
    return Promise.all([fetch('/api/admin/employees', { cache: 'no-store' }), fetch('/api/admin/services', { cache: 'no-store' })]).then(async ([staffResponse, servicesResponse]) => {
      if (staffResponse.status === 401 || servicesResponse.status === 401) { window.location.assign('/admin/login'); return; }
      if (!staffResponse.ok || !servicesResponse.ok) throw new Error('Load failed');
      const staff = adminEmployeeSchema.array().parse((await staffResponse.json()).employees);
      const catalog = adminServiceSchema.array().parse((await servicesResponse.json()).services);
      setEmployees(staff); setServices(catalog);
    }).catch(() => { setError('Δεν φορτώθηκαν τα στοιχεία της ομάδας. Δοκίμασε ξανά.'); })
      .finally(() => setLoading(false));
  }
  function reload() {
    setLoading(true);
    return load();
  }
  useEffect(() => { void load(); }, []);
  function edit(employee: AdminEmployee) {
    setEditing(employee); setForm({ name: employee.name, active: employee.active, serviceIds: employee.serviceIds }); setError(''); setNotice('');
    document.getElementById('employee-name')?.focus();
  }
  function reset() { setEditing(null); setForm(blank); setError(''); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('');
    const input = employeeInputSchema.safeParse(form);
    if (!input.success) { setError('Γράψε όνομα έως 120 χαρακτήρες και έλεγξε τις υπηρεσίες.'); return; }
    if (editing?.active && !form.active && !window.confirm('Να απενεργοποιηθεί ο εργαζόμενος; Δεν θα είναι διαθέσιμος στους πελάτες.')) return;
    setPending(true);
    try {
      const response = await fetch(editing ? `/api/admin/employees/${editing.id}` : '/api/admin/employees', {
        method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editing ? { ...input.data, version: editing.version } : input.data),
      });
      if (response.status === 401) { window.location.assign('/admin/login'); return; }
      const data = await response.json();
      if (!response.ok) {
        setError(response.status === 409 ? 'Τα στοιχεία άλλαξαν σε άλλη σελίδα. Πάτησε ξανά «Επεξεργασία» για τη νεότερη έκδοση.' : data.message ?? 'Η αποθήκευση απέτυχε.');
        if (response.status === 409 || response.status === 400) await reload();
        return;
      }
      reset(); await reload(); setNotice('Ο εργαζόμενος και οι υπηρεσίες του αποθηκεύτηκαν.');
    } catch { setError('Δεν ήταν δυνατή η αποθήκευση. Έλεγξε τον κατάλογο πριν δοκιμάσεις ξανά.'); }
    finally { setPending(false); }
  }
  function toggleService(id: string, checked: boolean) {
    setForm(previous => ({ ...previous, serviceIds: checked ? [...previous.serviceIds, id] : previous.serviceIds.filter(value => value !== id) }));
  }
  return <section className="service-manager employee-manager" aria-labelledby="manage-employees-heading">
    <div className="section-heading"><div><p className="eyebrow">Η ΟΜΑΔΑ ΣΟΥ</p><h2 id="manage-employees-heading">Εργαζόμενοι</h2></div></div>
    <p>Πρόσθεσε κουρείς και επίλεξε ποιες υπηρεσίες προσφέρει ο καθένας. Η απενεργοποίηση διατηρεί τα στοιχεία τους.</p>
    <div className="manager-grid"><div>
      {loading ? <p role="status">Φόρτωση εργαζομένων…</p> : employees.length ? <ul className="service-list">{employees.map(employee => <li key={employee.id}><div><h3>{employee.name}</h3><p>{employee.serviceIds.length ? employee.serviceIds.map(id => services.find(s => s.id === id)?.name ?? 'Υπηρεσία').join(' · ') : 'Δεν έχουν ανατεθεί υπηρεσίες'}</p><span className={employee.active ? 'status-active' : 'status-inactive'}>{employee.active ? 'Ενεργός' : 'Ανενεργός'}</span></div><button type="button" className="secondary-button" disabled={pending} onClick={() => edit(employee)} aria-label={`Επεξεργασία εργαζομένου: ${employee.name}`}>Επεξεργασία</button></li>)}</ul> : <p>Δεν υπάρχουν ακόμη εργαζόμενοι. Πρόσθεσε τον πρώτο από τη φόρμα.</p>}
      <button className="secondary-button" disabled={pending || loading} onClick={() => { setError(''); void reload(); }}>Ανανέωση εργαζομένων και υπηρεσιών</button>
    </div><form className="auth-form service-form" onSubmit={save}>
      <h3>{editing ? 'Επεξεργασία εργαζομένου' : 'Νέος εργαζόμενος'}</h3>
      <label htmlFor="employee-name">Όνομα εργαζομένου</label><input id="employee-name" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} required maxLength={120} disabled={pending} />
      <fieldset className="service-choices" disabled={pending || loading}><legend>Υπηρεσίες που προσφέρει</legend>
        {services.length ? services.map(service => <label className="checkbox-label" key={service.id}><input type="checkbox" checked={form.serviceIds.includes(service.id)} onChange={event => toggleService(service.id, event.target.checked)} />{service.name}{!service.active && ' (ανενεργή υπηρεσία)'}</label>) : <p>Πρόσθεσε πρώτα υπηρεσίες και πάτησε Ανανέωση.</p>}
      </fieldset>
      {!form.serviceIds.length && <p className="field-hint">Χωρίς ανατεθειμένες υπηρεσίες, ο εργαζόμενος δεν θα μπορεί να δεχτεί online κρατήσεις όταν ενεργοποιηθεί η λειτουργία.</p>}
      <label className="checkbox-label"><input type="checkbox" checked={form.active} onChange={event => setForm({ ...form, active: event.target.checked })} disabled={pending} />Ενεργός εργαζόμενος</label>
      <p className="field-hint">Εδώ δημιουργείται το προφίλ εργαζομένου. Το ωράριο ρυθμίζεται στην καρτέλα Ωράρια. Η πρόσβαση με προσωπικό κωδικό θα προστεθεί σε επόμενο βήμα.</p>
      {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
      <button className="button" type="submit" disabled={pending || loading}>{pending ? 'Αποθήκευση…' : editing ? 'Αποθήκευση αλλαγών' : 'Προσθήκη εργαζομένου'}</button>
      {editing && <button type="button" className="secondary-button" disabled={pending} onClick={reset}>Ακύρωση επεξεργασίας</button>}
    </form></div>
  </section>;
}
