import type { Metadata } from 'next';
import './globals.css';
import Link from 'next/link';
export const metadata: Metadata = { title: 'Κουρείο | Εφαρμογή επίδειξης', description: 'Τοπική εφαρμογή κουρείου με αποκλειστικά φανταστικά στοιχεία.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="el"><body>
    <div className="demo">Τοπική επίδειξη · Όλα τα στοιχεία είναι φανταστικά</div>
    <header><Link className="brand" href="/" aria-label="Κουρείο — αρχική"><span aria-hidden="true">✂</span> ΚΟΥΡΕΙΟ</Link><nav aria-label="Κύρια πλοήγηση"><Link href="/">Αρχική</Link><Link href="/services">Υπηρεσίες</Link><Link href="/admin">Διαχείριση</Link></nav></header>
    {children}
    <footer>Κουρείο · Φανταστική επιχείρηση επίδειξης</footer>
  </body></html>;
}
