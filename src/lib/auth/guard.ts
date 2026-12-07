import { NextResponse, type NextRequest } from 'next/server';
import { financeRepo } from '@/lib/db/repository';
import { isRequestAuthenticated } from './pin';

export async function requireAuth(req: NextRequest): Promise<NextResponse | null> {
  const sec = await financeRepo.getSecurity();
  const hasPin = Boolean(sec.pin_hash && sec.pin_salt);
  if (!isRequestAuthenticated(req, hasPin)) {
    return NextResponse.json({ error: 'UNAUTHORIZED', locked: true }, { status: 401 });
  }
  return null;
}
