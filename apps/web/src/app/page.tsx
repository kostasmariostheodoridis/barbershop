const services = [
  { name: 'Ανδρικό κούρεμα', duration: '30 λεπτά', price: '15 €' },
  { name: 'Περιποίηση γενειάδας', duration: '15 λεπτά', price: '8 €' },
  { name: 'Κούρεμα & γενειάδα', duration: '45 λεπτά', price: '20 €' },
];
export default function Home() {
  return <main>
    <div className="demo">Τοπική επίδειξη · Όλα τα στοιχεία είναι φανταστικά</div>
    <header><a href="/" aria-label="Κουρείο — αρχική"><span aria-hidden="true">✂</span> ΚΟΥΡΕΙΟ</a><span className="tag">BARBERSHOP MASTER</span></header>
    <section className="hero"><p className="eyebrow">Η ΠΕΡΙΠΟΙΗΣΗ ΕΧΕΙ ΤΟΝ ΧΡΟΝΟ ΤΗΣ</p><h1>Το στυλ σου.<br/><em>Η δική σου στιγμή.</em></h1><p className="intro">Κούρεμα και περιποίηση με προσοχή στη λεπτομέρεια. Γνώρισε τις υπηρεσίες της δοκιμαστικής μας εφαρμογής.</p><a className="button" href="#services">Δες τις υπηρεσίες <span aria-hidden="true">↗</span></a></section>
    <section id="services" className="services"><p className="eyebrow">ΑΠΛΑ ΚΑΙ ΞΕΚΑΘΑΡΑ</p><h2>Οι υπηρεσίες μας</h2><div className="grid">{services.map(s=><article key={s.name}><span className="duration">{s.duration}</span><h3>{s.name}</h3><p className="price">{s.price}</p></article>)}</div></section>
    <aside><strong>Η εφαρμογή χτίζεται βήμα-βήμα.</strong><p>Οι online κρατήσεις δεν είναι ακόμη διαθέσιμες σε αυτή τη δοκιμαστική έκδοση.</p></aside>
    <footer>Κουρείο · Φανταστική επιχείρηση επίδειξης</footer>
  </main>;
}
