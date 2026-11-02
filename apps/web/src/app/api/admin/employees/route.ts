import type { NextRequest } from 'next/server';
import { proxyAdmin } from '../../../../lib/admin-proxy';
export async function GET(request: NextRequest) { return proxyAdmin(request, '/api/admin/employees', 16384); }
export async function POST(request: NextRequest) { return proxyAdmin(request, '/api/admin/employees', 16384); }
