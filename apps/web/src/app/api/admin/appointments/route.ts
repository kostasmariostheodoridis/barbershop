import type {NextRequest} from 'next/server';
import {appointmentCalendarQuerySchema} from '@barbershop/contracts';
import {proxyAdmin} from '../../../../lib/admin-proxy';
export async function GET(request:NextRequest){const query=appointmentCalendarQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));if(!query.success)return Response.json({message:'Μη έγκυρη ημερομηνία.'},{status:400});return proxyAdmin(request,`/api/admin/appointments?${new URLSearchParams({date:query.data.date,view:query.data.view,...(query.data.employeeId?{employeeId:query.data.employeeId}:{})})}`);}
export async function POST(request:NextRequest){return proxyAdmin(request,'/api/admin/appointments');}
