import type {NextRequest} from 'next/server';
import {appointmentDayQuerySchema} from '@barbershop/contracts';
import {proxyAdmin} from '../../../../lib/admin-proxy';
export async function GET(request:NextRequest){const query=appointmentDayQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));if(!query.success)return Response.json({message:'Μη έγκυρη ημερομηνία.'},{status:400});return proxyAdmin(request,`/api/admin/appointments?${new URLSearchParams(query.data)}`);}
export async function POST(request:NextRequest){return proxyAdmin(request,'/api/admin/appointments');}
