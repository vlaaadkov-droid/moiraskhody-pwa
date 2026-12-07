import { NextResponse, type NextRequest } from 'next/server';
import { financeRepo } from '@/lib/db/repository';
import { createSessionToken, isRequestAuthenticated, SESSION_COOKIE_NAME } from '@/lib/auth/pin';
import { consumeWebAuthnChallenge, issueWebAuthnChallenge } from '@/lib/auth/webauthn';

export async function GET() {
  const sec = await financeRepo.getSecurity();
  const challenge = issueWebAuthnChallenge();
  return NextResponse.json({
    challenge,
    allowCredentials: sec.webauthn_credentials.map((c) => ({ id: c.id, type: 'public-key' })),
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    action?: 'register' | 'verify';
    credentialId?: string;
    publicKey?: string;
    deviceName?: string;
  };

  const sec = await financeRepo.getSecurity();
  const challenge = consumeWebAuthnChallenge();
  if (!challenge) {
    return NextResponse.json({ error: 'Срок WebAuthn-челленджа истёк' }, { status: 400 });
  }

  if (body.action === 'register') {
    const hasPin = Boolean(sec.pin_hash && sec.pin_salt);
    if (hasPin && !isRequestAuthenticated(req, true)) {
      return NextResponse.json({ error: 'Сначала разблокируйте приложение' }, { status: 401 });
    }
    if (!body.credentialId) {
      return NextResponse.json({ error: 'Отсутствует credentialId' }, { status: 400 });
    }
    const nextCreds = [
      ...sec.webauthn_credentials.filter((c) => c.id !== body.credentialId),
      {
        id: body.credentialId,
        publicKey: body.publicKey || 'passkey',
        counter: 0,
        deviceName: body.deviceName || 'Текущее устройство',
        createdAt: new Date().toISOString(),
      },
    ];
    await financeRepo.updateSecurity({ webauthn_credentials: nextCreds });
    return NextResponse.json({ ok: true, count: nextCreds.length });
  }

  if (body.action === 'verify') {
    const matched = sec.webauthn_credentials.find((c) => c.id === body.credentialId);
    if (!matched) {
      return NextResponse.json({ error: 'Ключ биометрии не найден' }, { status: 401 });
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

  return NextResponse.json({ error: 'Некорректное действие' }, { status: 400 });
}
