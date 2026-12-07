"use client";
import { useEffect, useState, type FormEvent } from 'react';
import { adminServiceSchema, serviceInputSchema, type AdminService } from '@barbershop/contracts';
const blank = { name: '', duration: '30', price: '', active: true };
const money = new Intl.NumberFormat('el-GR', { style: 'currency', currency: 'EUR' });
export default function ServiceManager() {
  const [services, setServices] = useState<AdminService[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [editing, setEditing] = useState<AdminService | null>(null);
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  function load() {
    return fetch('/api/admin/services', { cache: 'no-store' }).then(async (response) => {
      if (response.status === 401) { window.location.assign('/admin/login'); return; }
      if (!response.ok) throw new Error('Ο κατάλογος δεν φορτώθηκε. Δοκίμασε ξανά.');
      const data = await response.json(); setServices(adminServiceSchema.array().parse(data.services));
    }).catch(() => { setError('Ο κατάλογος δεν φορτώθηκε. Δοκίμασε ξανά.'); })
      .finally(() => setLoading(false));
  }
  function reload() {
    setLoading(true);
    return load();
  }
  useEffect(() => { void load(); }, []);
  function edit(service: AdminService) {
    setEditing(service); setForm({ name: service.name, duration: String(service.durationMinutes), price: (service.priceCents / 100).toFixed(2).replace('.', ','), active: service.active });
    setError(''); setNotice('');
    document.getElementById('service-name')?.focus();
  }
  function reset() { setEditing(null); setForm(blank); setError(''); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setNotice('');
    if (!/^\d{1,7}([.,]\d{1,2})?$/.test(form.price.trim())) { setError('Γράψε έγκυρη τιμή, π.χ. 15 ή 15,50.'); return; }
    const [euros, cents = ''] = form.price.trim().replace(',', '.').split('.');
    const input = serviceInputSchema.safeParse({ name: form.name, durationMinutes: Number(form.duration), priceCents: Number(euros) * 100 + Number(cents.padEnd(2, '0')), active: form.active });
    if (!input.success) { setError('Έλεγξε τα στοιχεία: όνομα έως 120 χαρακτήρες, διάρκεια 1–1440 λεπτά και έγκυρη τιμή.'); return; }
    if (editing?.active && !form.active && !window.confirm('Να απενεργοποιηθεί η υπηρεσία; Δεν θα εμφανίζεται πλέον στον δημόσιο κατάλογο.')) return;
    setPending(true);
    try {
      const response = await fetch(editing ? `/api/admin/services/${editing.id}` : '/api/admin/services', {
        method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editing ? { ...input.data, version: editing.version } : input.data),
      });
      if (response.status === 401) { window.location.assign('/admin/login'); return; }
      const data = await response.json();
      if (!response.ok) {
        setError(response.status === 409 ? 'Η υπηρεσία άλλαξε σε άλλη σελίδα. Πάτησε ξανά «Επεξεργασία» για να φορτώσεις τη νεότερη έκδοση.' : data.message ?? 'Η αποθήκευση απέτυχε.');
        if (response.status === 409) await reload();
        return;
      }
      reset(); await reload(); setNotice('Η υπηρεσία αποθηκεύτηκε. Ο δημόσιος κατάλογος έχει ενημερωθεί.');
    } catch { setError('Δεν ήταν δυνατή η αποθήκευση. Έλεγξε τον κατάλογο πριν δοκιμάσεις ξανά.'); }
    finally { setPending(false); }
  }
  return <section className="service-manager" aria-labelledby="manage-services-heading">
    <div className="section-heading"><div><p className="eyebrow">ΚΑΤΑΛΟΓΟΣ</p><h2 id="manage-services-heading">Υπηρεσίες</h2></div><a href="/services" target="_blank" rel="noopener noreferrer">Προβολή ιστοσελίδας ↗</a></div>
    <p>Διαχειρίσου τις τιμές και τις διάρκειες. Οι ανενεργές υπηρεσίες διατηρούνται, αλλά δεν εμφανίζονται στους πελάτες.</p>
    <div className="manager-grid"><div>
      {loading ? <p role="status">Φόρτωση υπηρεσιών…</p> : services.length ? <ul className="service-list">{services.map(service => <li key={service.id}><div><h3>{service.name}</h3><p>{service.durationMinutes} λεπτά · {money.format(service.priceCents / 100)}</p><span className={service.active ? 'status-active' : 'status-inactive'}>{service.active ? 'Ενεργή' : 'Ανενεργή'}</span></div><button type="button" className="secondary-button" disabled={pending} onClick={() => edit(service)} aria-label={`Επεξεργασία: ${service.name}`}>Επεξεργασία</button></li>)}</ul> : <p>Δεν υπάρχουν ακόμη υπηρεσίες. Πρόσθεσε την πρώτη από τη φόρμα.</p>}
      <button className="secondary-button" disabled={pending || loading} onClick={() => { setError(''); void reload(); }}>Ανανέωση καταλόγου</button>
    </div><form className="auth-form service-form" onSubmit={save}>
      <h3>{editing ? 'Επεξεργασία υπηρεσίας' : 'Νέα υπηρεσία'}</h3>
      <label htmlFor="service-name">Όνομα υπηρεσίας</label><input id="service-name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required maxLength={120} disabled={pending} />
      <label htmlFor="service-duration">Διάρκεια σε λεπτά</label><input id="service-duration" type="number" min="1" max="1440" step="1" value={form.duration} onChange={e => setForm({ ...form, duration: e.target.value })} required disabled={pending} />
      <label htmlFor="service-price">Τιμή σε ευρώ</label><input id="service-price" inputMode="decimal" placeholder="15,00" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} required maxLength={10} disabled={pending} />
      <label className="checkbox-label"><input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} disabled={pending} />Ενεργή στον δημόσιο κατάλογο</label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      <button className="button" type="submit" disabled={pending || loading}>{pending ? 'Αποθήκευση…' : editing ? 'Αποθήκευση αλλαγών' : 'Προσθήκη υπηρεσίας'}</button>
      {editing && <button type="button" className="secondary-button" disabled={pending} onClick={reset}>Ακύρωση επεξεργασίας</button>}
    </form></div>
  </section>;
}
