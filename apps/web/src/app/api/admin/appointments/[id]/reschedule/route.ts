import type {NextRequest} from 'next/server';
import {serviceIdSchema} from '@barbershop/contracts';
import {proxyAdmin} from '../../../../../../lib/admin-proxy';
export async function POST(request:NextRequest,context:{params:Promise<{id:string}>}){const id=serviceIdSchema.safeParse((await context.params).id);if(!id.success)return Response.json({message:'Μη έγκυρο ραντεβού.'},{status:400});return proxyAdmin(request,`/api/admin/appointments/${id.data}/reschedule`);}
