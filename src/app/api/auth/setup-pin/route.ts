import { NextResponse, type NextRequest } from 'next/server';
import { financeRepo } from '@/lib/db/repository';
import { createSessionToken, hashPin, isRequestAuthenticated, SESSION_COOKIE_NAME } from '@/lib/auth/pin';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { pin?: string; disable?: boolean };
  const sec = await financeRepo.getSecurity();
  const hasPin = Boolean(sec.pin_hash && sec.pin_salt);

  // If a PIN already exists, caller must already be authenticated to change or remove it
  if (hasPin && !isRequestAuthenticated(req, true)) {
    return NextResponse.json({ error: 'Требуется текущая авторизация' }, { status: 401 });
  }

  if (body.disable) {
    await financeRepo.updateSecurity({ pin_hash: null, pin_salt: null });
    return NextResponse.json({ ok: true, hasPin: false });
  }

  const pin = String(body.pin ?? '').trim();
  if (!/^\d{4,6}$/.test(pin)) {
    return NextResponse.json({ error: 'PIN должен состоять из 4–6 цифр' }, { status: 400 });
  }

  const { hash, salt } = hashPin(pin);
  await financeRepo.updateSecurity({ pin_hash: hash, pin_salt: salt });

  const token = createSessionToken();
  const res = NextResponse.json({ ok: true, hasPin: true });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
