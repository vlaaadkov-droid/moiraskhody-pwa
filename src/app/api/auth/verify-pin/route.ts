import { NextResponse, type NextRequest } from 'next/server';
import { financeRepo } from '@/lib/db/repository';
import { createSessionToken, SESSION_COOKIE_NAME, verifyPinHash } from '@/lib/auth/pin';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { pin?: string };
  const pin = String(body.pin ?? '').trim();

  const sec = await financeRepo.getSecurity();
  if (!sec.pin_hash || !sec.pin_salt) {
    return NextResponse.json({ ok: true });
  }

  const valid = verifyPinHash(pin, sec.pin_hash, sec.pin_salt);
  if (!valid) {
    return NextResponse.json({ error: 'Неверный PIN-код' }, { status: 401 });
  }

  const token = createSessionToken();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
