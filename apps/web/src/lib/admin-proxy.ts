import type { NextRequest } from 'next/server';
export async function proxyAdmin(request: NextRequest, path: string, bodyLimit = 4096) {
  const webOrigin = process.env.WEB_ORIGIN ?? 'http://127.0.0.1:3000';
  const write = request.method !== 'GET';
  if (write && request.headers.get('origin') !== webOrigin) return Response.json({ message: 'Η ενέργεια δεν επιτρέπεται.' }, { status: 403 });
  if (write && !request.headers.get('content-type')?.startsWith('application/json')) return Response.json({ message: 'Μη έγκυρο αίτημα.' }, { status: 415 });
  try {
    let body: string | undefined;
    if (write) {
      const reader = request.body?.getReader(); const chunks: Uint8Array[] = []; let size = 0;
      if (reader) while (true) {
        const chunk = await reader.read(); if (chunk.done) break;
        size += chunk.value.length;
        if (size > bodyLimit) { await reader.cancel(); return Response.json({ message: 'Το αίτημα είναι πολύ μεγάλο.' }, { status: 413 }); }
        chunks.push(chunk.value);
      }
      body = Buffer.concat(chunks).toString('utf8') || '{}';
    }
    const upstream = await fetch(`${process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3001'}${path}`, {
      method: request.method, headers: { 'Content-Type': 'application/json', origin: webOrigin, cookie: request.headers.get('cookie') ?? '' },
      body, cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    return new Response(await upstream.text(), { status: upstream.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  } catch { return Response.json({ message: 'Η διαχείριση δεν είναι προσωρινά διαθέσιμη.' }, { status: 503 }); }
}
