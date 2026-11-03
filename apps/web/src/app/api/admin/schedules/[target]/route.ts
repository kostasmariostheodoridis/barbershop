import type { NextRequest } from 'next/server';
import { scheduleTargetSchema } from '@barbershop/contracts';
import { proxyAdmin } from '../../../../../lib/admin-proxy';
export async function PUT(request: NextRequest, context: { params: Promise<{ target: string }> }) {
  const target = scheduleTargetSchema.safeParse((await context.params).target);
  if (!target.success) return Response.json({ message: 'Μη έγκυρο ωράριο.' }, { status: 400 });
  return proxyAdmin(request, `/api/admin/schedules/${target.data}`, 16384);
}
