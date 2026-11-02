import type { NextRequest } from 'next/server';
export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  if (!['login', 'logout'].includes(action)) return Response.json({ message: 'Δεν βρέθηκε.' }, { status: 404 });
  const webOrigin = process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000';
  if (request.headers.get('origin') !== webOrigin) return Response.json({ message: 'Η ενέργεια δεν επιτρέπεται.' }, { status: 403 });
  if (!request.headers.get('content-type')?.startsWith('application/json')) return Response.json({ message: 'Μη έγκυρο αίτημα.' }, { status: 415 });
  try {
    // Bound the body before forwarding; never log passwords or cookies.
    const reader = request.body?.getReader();
    const chunks: Uint8Array[] = []; let size = 0;
    if (reader) {
      while (true) {
        const chunk = await reader.read(); if (chunk.done) break;
        size += chunk.value.length;
        if (size > 4096) { await reader.cancel(); return Response.json({ message: 'Το αίτημα είναι πολύ μεγάλο.' }, { status: 413 }); }
        chunks.push(chunk.value);
      }
    }
    const body = Buffer.concat(chunks).toString('utf8');
    const response = await fetch(`${process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3001'}/api/auth/${action}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', origin: webOrigin, cookie: request.headers.get('cookie') ?? '' },
      body: body || '{}', cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    for (const cookie of response.headers.getSetCookie()) headers.append('Set-Cookie', cookie);
    return new Response(await response.text(), { status: response.status, headers });
  } catch { return Response.json({ message: 'Η σύνδεση δεν είναι προσωρινά διαθέσιμη.' }, { status: 503 }); }
}
