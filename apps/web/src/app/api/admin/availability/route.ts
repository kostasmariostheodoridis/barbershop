import type {NextRequest} from 'next/server';
import {availabilityQuerySchema} from '@barbershop/contracts';
import {proxyAdmin} from '../../../../lib/admin-proxy';
export async function GET(request:NextRequest){const query=availabilityQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));if(!query.success)return Response.json({message:'Μη έγκυρη επιλογή.'},{status:400});return proxyAdmin(request,`/api/admin/availability?${new URLSearchParams(query.data)}`);}
