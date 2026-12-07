import { NextResponse, type NextRequest } from 'next/server';
import { financeRepo } from '@/lib/db/repository';
import { isRequestAuthenticated } from '@/lib/auth/pin';

export async function GET(req: NextRequest) {
  const sec = await financeRepo.getSecurity();
  const hasPin = Boolean(sec.pin_hash && sec.pin_salt);
  const authenticated = isRequestAuthenticated(req, hasPin);

  return NextResponse.json({
    hasPin,
    authenticated,
    hasWebAuthn: sec.webauthn_credentials.length > 0,
    themeAccent: sec.theme_accent,
    storageMode: financeRepo.storageMode,
  });
}
