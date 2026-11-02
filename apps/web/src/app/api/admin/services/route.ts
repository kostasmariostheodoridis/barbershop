import type { NextRequest } from 'next/server';
import { proxyAdmin } from '../../../../lib/admin-proxy';
export async function GET(request: NextRequest) { return proxyAdmin(request, '/api/admin/services'); }
export async function POST(request: NextRequest) { return proxyAdmin(request, '/api/admin/services'); }
