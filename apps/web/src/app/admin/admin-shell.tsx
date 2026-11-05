import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { sessionUserSchema } from '@barbershop/contracts';
import LogoutButton from './logout-button';
import Link from 'next/link';
export default async function AdminShell({ children, current }: { children: React.ReactNode; current: 'services' | 'employees' | 'schedules' | 'exceptions' | 'appointments' | 'customers' }) {
  const token = (await cookies()).get('barbershop_session')?.value;
  if (!token) redirect('/admin/login');
  let response;
  try {
    response = await fetch(`${process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3001'}/api/admin/access`, {
      headers: { cookie: `barbershop_session=${encodeURIComponent(token)}` }, cache: 'no-store', signal: AbortSignal.timeout(5000),
    });
  } catch { return <main className="auth-page"><h1>Διαχείριση</h1><p role="status">Η υπηρεσία δεν είναι προσωρινά διαθέσιμη. Δοκίμασε ξανά σε λίγο.</p></main>; }
  if (response.status === 401) redirect('/admin/login');
  if (response.status === 403) return <main className="auth-page"><h1>Περιορισμένη πρόσβαση</h1><p>Αυτή η σελίδα είναι διαθέσιμη μόνο στον ιδιοκτήτη.</p><LogoutButton /></main>;
  if (!response.ok) return <main className="auth-page"><h1>Διαχείριση</h1><p role="status">Η υπηρεσία δεν είναι προσωρινά διαθέσιμη.</p></main>;
  const { user } = await response.json();
  const account = sessionUserSchema.parse(user);
  return <main className="admin-page"><p className="eyebrow">ΧΩΡΟΣ ΙΔΙΟΚΤΗΤΗ</p><h1>Καλώς ήρθες, {account.username}.</h1><p className="intro">Έχεις συνδεθεί με ασφάλεια στη διαχείριση του κουρείου.</p><nav className="admin-section-nav" aria-label="Καρτέλες διαχείρισης">{[['customers', 'Πελάτες'], ['appointments', 'Ραντεβού'], ['services', 'Υπηρεσίες'], ['employees', 'Εργαζόμενοι'], ['schedules', 'Ωράρια'], ['exceptions', 'Αργίες & άδειες']].map(([key, title]) => <Link key={key} href={`/admin/${key}`} aria-current={current === key ? 'page' : undefined}>{title}</Link>)}</nav>{children}<LogoutButton /></main>;
}
