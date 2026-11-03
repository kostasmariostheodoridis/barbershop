import Link from 'next/link';
import { catalogSchema } from '@barbershop/contracts';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Υπηρεσίες | Κουρείο' };
export default async function ServicesPage() {
  let catalog;
  try {
    const origin = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3001';
    const response = await fetch(`${origin}/api/public/catalog`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('Catalog unavailable');
    catalog = catalogSchema.parse(await response.json());
  } catch {
    return <main className="services services-page"><h1>Υπηρεσίες</h1><p role="status" className="intro">Οι υπηρεσίες δεν είναι προσωρινά διαθέσιμες. Παρακαλούμε δοκίμασε ξανά σε λίγο.</p><a className="button" href="/services">Δοκίμασε ξανά</a></main>;
  }
  const price = new Intl.NumberFormat('el-GR', { style: 'currency', currency: catalog.business.currency });
  return <main>
    <section className="services services-page"><p className="eyebrow">ΑΠΛΑ ΚΑΙ ΞΕΚΑΘΑΡΑ</p><h1>Οι υπηρεσίες μας</h1><p className="intro">Διάλεξε την περιποίηση που σου ταιριάζει. Δες τη διάρκεια και την τιμή κάθε υπηρεσίας.</p><div className="grid">{catalog.services.map(s=><article key={s.id}><span className="duration">{s.durationMinutes} λεπτά</span><h2>{s.name}</h2><p className="price">{price.format(s.priceCents / 100)}</p><Link className="service-availability-link" href={`/booking?service=${s.id}`}>Δες διαθέσιμες ώρες ↗</Link></article>)}</div>{catalog.services.length === 0 && <p role="status">Δεν υπάρχουν διαθέσιμες υπηρεσίες αυτή τη στιγμή.</p>}</section>
    <aside><strong>{catalog.business.isDemo ? 'Δοκιμαστικός κατάλογος υπηρεσιών.' : 'Οι υπηρεσίες μας.'}</strong><p>Επίλεξε διαθέσιμη ώρα και επιβεβαίωσε το ραντεβού σου.</p></aside>
  </main>;
}
