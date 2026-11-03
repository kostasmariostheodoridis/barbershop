import { bookingContextSchema } from '@barbershop/contracts';
import type { Metadata } from 'next';
import BookingAvailability from './booking-availability';
export const metadata: Metadata = { title: 'Διαθέσιμες ώρες | Κουρείο' };
export default async function BookingPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const params = await searchParams;
  let context;
  try {
    const response = await fetch(`${process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3001'}/api/public/booking-context`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('Unavailable');
    context = bookingContextSchema.parse(await response.json());
  } catch { return <main className="auth-page"><h1>Διαθέσιμες ώρες</h1><p role="status">Δεν ήταν δυνατή η φόρτωση. Παρακαλούμε δοκίμασε ξανά.</p><a className="button" href="/booking">Δοκίμασε ξανά</a></main>; }
  return <main className="booking-page"><p className="eyebrow">ΒΡΕΣ ΤΗ ΣΤΙΓΜΗ ΣΟΥ</p><h1>Διαθέσιμες ώρες</h1><p className="intro">Επίλεξε υπηρεσία, κουρέα και ημερομηνία. Θα δεις μόνο τις ώρες που μπορούν να εξυπηρετήσουν ολόκληρη τη διάρκεια της υπηρεσίας.</p><BookingAvailability context={context} initialService={params.service} /></main>;
}
