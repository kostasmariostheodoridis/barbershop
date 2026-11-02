import type { NextRequest } from 'next/server';
import { serviceIdSchema } from '@barbershop/contracts';
import { proxyAdmin } from '../../../../../lib/admin-proxy';
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const id = serviceIdSchema.safeParse((await context.params).id);
  if (!id.success) return Response.json({ message: 'Μη έγκυρος εργαζόμενος.' }, { status: 400 });
  return proxyAdmin(request, `/api/admin/employees/${id.data}`, 16384);
}
