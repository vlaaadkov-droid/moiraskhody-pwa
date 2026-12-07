import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth/guard';
import { financeRepo } from '@/lib/db/repository';
import type { BankCode } from '@/types/finance';

export async function GET(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const snap = await financeRepo.getSnapshot();
  const sorted = [...snap.accounts].sort((a, b) => a.sort_order - b.sort_order);
  return NextResponse.json({
    accounts: sorted.filter((a) => !a.is_archived),
    archivedAccounts: sorted.filter((a) => Boolean(a.is_archived)),
  });
}

export async function POST(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as {
    bankCode?: BankCode;
    name?: string;
    last4?: string;
    ownBalance?: number;
    creditLimitTotal?: number;
  } | null;

  const validBanks: BankCode[] = ['sber', 'alfa', 'halva', 'yandex_pay', 'yandex_split'];
  if (!body?.bankCode || !validBanks.includes(body.bankCode)) {
    return NextResponse.json({ error: 'Выберите корректный банк' }, { status: 400 });
  }
  if (!body.name?.trim()) {
    return NextResponse.json({ error: 'Укажите название карты' }, { status: 400 });
  }

  const created = await financeRepo.createAccount({
    bankCode: body.bankCode,
    name: body.name.trim(),
    last4: body.last4,
    ownBalance: Number(body.ownBalance ?? 0),
    creditLimitTotal: Number(body.creditLimitTotal ?? 0),
  });

  return NextResponse.json({ ok: true, account: created }, { status: 201 });
}
