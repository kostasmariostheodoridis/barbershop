import type {NextRequest} from 'next/server';
import {proxyAdmin} from '../../../../lib/admin-proxy';
export async function GET(request:NextRequest){return proxyAdmin(request,`/api/employee/appointments?${new URLSearchParams({date:request.nextUrl.searchParams.get('date')??''})}`);}
