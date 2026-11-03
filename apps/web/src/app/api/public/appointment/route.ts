import type {NextRequest} from 'next/server';
import {proxyCustomer} from '../../../../lib/customer-proxy';
export async function GET(request:NextRequest){return proxyCustomer(request,'/api/public/appointment');}
