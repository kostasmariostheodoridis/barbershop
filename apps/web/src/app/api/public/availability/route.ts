import type { NextRequest } from 'next/server';
import { availabilityQuerySchema } from '@barbershop/contracts';
export async function GET(request: NextRequest) {
  const input = availabilityQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!input.success) return Response.json({ message: 'Επίλεξε υπηρεσία, ημερομηνία και κουρέα.' }, { status: 400 });
  try {
    const query = new URLSearchParams(input.data);
    const response = await fetch(`${process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3001'}/api/public/availability?${query}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    return new Response(await response.text(), { status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  } catch { return Response.json({ message: 'Οι διαθέσιμες ώρες δεν φορτώθηκαν. Δοκίμασε ξανά.' }, { status: 503 }); }
}
