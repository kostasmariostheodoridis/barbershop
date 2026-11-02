import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Κουρείο | Εφαρμογή επίδειξης', description: 'Τοπική εφαρμογή κουρείου με αποκλειστικά φανταστικά στοιχεία.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="el"><body>{children}</body></html>;
}
