import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Υπηρεσίες | Κουρείο' };
const services = [
  { name: 'Ανδρικό κούρεμα', duration: '30 λεπτά', price: '15 €' },
  { name: 'Περιποίηση γενειάδας', duration: '15 λεπτά', price: '8 €' },
  { name: 'Κούρεμα & γενειάδα', duration: '45 λεπτά', price: '20 €' },
];
export default function ServicesPage() {
  return <main>
    <section className="services services-page"><p className="eyebrow">ΑΠΛΑ ΚΑΙ ΞΕΚΑΘΑΡΑ</p><h1>Οι υπηρεσίες μας</h1><p className="intro">Διάλεξε την περιποίηση που σου ταιριάζει. Δες τη διάρκεια και την τιμή κάθε υπηρεσίας.</p><div className="grid">{services.map(s=><article key={s.name}><span className="duration">{s.duration}</span><h2>{s.name}</h2><p className="price">{s.price}</p></article>)}</div></section>
    <aside><strong>Δοκιμαστικός κατάλογος υπηρεσιών.</strong><p>Οι online κρατήσεις δεν είναι ακόμη διαθέσιμες.</p></aside>
  </main>;
}
