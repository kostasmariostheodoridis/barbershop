import type {NextRequest} from 'next/server';
import {serviceIdSchema,rescheduleQuerySchema} from '@barbershop/contracts';
import {proxyAdmin} from '../../../../../../lib/admin-proxy';
export async function GET(request:NextRequest,context:{params:Promise<{id:string}>}){const id=serviceIdSchema.safeParse((await context.params).id),query=rescheduleQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));if(!id.success||!query.success)return Response.json({message:'Μη έγκυρη επιλογή.'},{status:400});return proxyAdmin(request,`/api/admin/appointments/${id.data}/reschedule-options?${new URLSearchParams(query.data)}`);}
