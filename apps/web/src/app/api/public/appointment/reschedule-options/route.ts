import type {NextRequest} from 'next/server';
import {rescheduleQuerySchema} from '@barbershop/contracts';
import {proxyCustomer} from '../../../../../lib/customer-proxy';
export async function GET(request:NextRequest){const query=rescheduleQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));if(!query.success)return Response.json({message:'Μη έγκυρη επιλογή.'},{status:400});return proxyCustomer(request,`/api/public/appointment/reschedule-options?${new URLSearchParams(query.data)}`);}
