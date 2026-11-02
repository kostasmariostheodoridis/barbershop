import Link from 'next/link';
export default function Home() {
  return <main>
    <section className="hero"><p className="eyebrow">Η ΠΕΡΙΠΟΙΗΣΗ ΕΧΕΙ ΤΟΝ ΧΡΟΝΟ ΤΗΣ</p><h1>Το στυλ σου.<br/><em>Η δική σου στιγμή.</em></h1><p className="intro">Κούρεμα και περιποίηση με προσοχή στη λεπτομέρεια. Γνώρισε τις υπηρεσίες της δοκιμαστικής μας εφαρμογής.</p><Link className="button" href="/services">Δες τις υπηρεσίες <span aria-hidden="true">↗</span></Link></section>
    <aside><strong>Η εφαρμογή χτίζεται βήμα-βήμα.</strong><p>Οι online κρατήσεις δεν είναι ακόμη διαθέσιμες σε αυτή τη δοκιμαστική έκδοση.</p></aside>
  </main>;
}
