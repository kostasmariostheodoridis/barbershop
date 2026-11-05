import type {NextRequest} from 'next/server';
import {proxyAdmin} from '../../../../lib/admin-proxy';
export async function GET(request:NextRequest){return proxyAdmin(request,`/api/admin/customers?${new URLSearchParams({q:request.nextUrl.searchParams.get('q')??''})}`);}
