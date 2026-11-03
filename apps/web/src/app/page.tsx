import Link from 'next/link';
export default function Home() {
  return <main>
    <section className="hero"><p className="eyebrow">Η ΠΕΡΙΠΟΙΗΣΗ ΕΧΕΙ ΤΟΝ ΧΡΟΝΟ ΤΗΣ</p><h1>Το στυλ σου.<br/><em>Η δική σου στιγμή.</em></h1><p className="intro">Κούρεμα και περιποίηση με προσοχή στη λεπτομέρεια. Γνώρισε τις υπηρεσίες της δοκιμαστικής μας εφαρμογής.</p><Link className="button" href="/services">Δες τις υπηρεσίες <span aria-hidden="true">↗</span></Link></section>
    <aside><strong>Δοκίμασε την online κράτηση.</strong><p>Επίλεξε υπηρεσία, βρες διαθέσιμη ώρα και κλείσε ένα δοκιμαστικό ραντεβού με φανταστικά στοιχεία.</p></aside>
  </main>;
}
