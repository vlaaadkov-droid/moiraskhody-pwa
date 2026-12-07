import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth/guard';
import { financeRepo } from '@/lib/db/repository';
import type { ThemeAccent } from '@/types/finance';

export async function GET(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const snap = await financeRepo.getSnapshot();
  return NextResponse.json({
    themeAccent: snap.app_security.theme_accent,
    hasPin: Boolean(snap.app_security.pin_hash && snap.app_security.pin_salt),
    webauthnCount: snap.app_security.webauthn_credentials.length,
    ingestLogs: snap.ingest_logs.slice(0, 15),
    archivedAccounts: snap.accounts.filter((a) => Boolean(a.is_archived)),
    storageMode: financeRepo.storageMode,
    webhookTokenConfigured: Boolean(process.env.INGEST_API_TOKEN),
  });
}

export async function PATCH(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => ({}))) as { themeAccent?: ThemeAccent };
  if (body.themeAccent && ['emerald', 'violet', 'crimson', 'teal'].includes(body.themeAccent)) {
    await financeRepo.updateSecurity({ theme_accent: body.themeAccent });
  }
  return NextResponse.json({ ok: true });
}
