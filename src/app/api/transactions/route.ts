import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth/guard';
import { financeRepo } from '@/lib/db/repository';
import { computeDedupHash } from '@/lib/parsers/dedup';
import type { FundsSource, TxType } from '@/types/finance';

export async function GET(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const snap = await financeRepo.getSnapshot();
  const sp = req.nextUrl.searchParams;
  const accountSlug = sp.get('account');
  const categoryId = sp.get('categoryId');
  const fundsSource = sp.get('fundsSource');
  const txType = sp.get('txType');
  const period = sp.get('period'); // week | month | year | all
  const search = (sp.get('search') || '').trim().toLowerCase();
  const needsReview = sp.get('needsReview');

  const accountById = new Map(snap.accounts.map((a) => [a.id, a]));
  const catById = new Map(snap.categories.map((c) => [c.id, c]));

  let cutoffMs = 0;
  if (period === 'week') cutoffMs = Date.now() - 7 * 86400_000;
  else if (period === 'month') cutoffMs = Date.now() - 30 * 86400_000;
  else if (period === 'year') cutoffMs = Date.now() - 365 * 86400_000;

  const filtered = snap.transactions
    .filter((tx) => {
      if (accountSlug && accountSlug !== 'all') {
        const acc = accountById.get(tx.account_id);
        const target = tx.transfer_to_account_id ? accountById.get(tx.transfer_to_account_id) : null;
        if (acc?.slug !== accountSlug && target?.slug !== accountSlug) return false;
      }
      if (categoryId && categoryId !== 'all' && tx.category_id !== categoryId) return false;
      if (fundsSource && fundsSource !== 'all' && tx.funds_source !== fundsSource) return false;
      if (txType && txType !== 'all' && tx.tx_type !== txType) return false;
      if (needsReview === 'true' && !tx.needs_review) return false;
      if (cutoffMs && new Date(tx.occurred_at).getTime() < cutoffMs) return false;
      if (search) {
        const catName = tx.category_id ? catById.get(tx.category_id)?.name.toLowerCase() ?? '' : '';
        const accName = accountById.get(tx.account_id)?.name.toLowerCase() ?? '';
        const haystack = `${tx.merchant} ${tx.description} ${catName} ${accName}`.toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

  return NextResponse.json({
    transactions: filtered,
    accounts: snap.accounts.filter((a) => !a.is_archived).sort((a, b) => a.sort_order - b.sort_order),
    allAccounts: snap.accounts,
    categories: snap.categories,
  });
}

export async function POST(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as {
    accountId?: string;
    transferToAccountId?: string | null;
    txType?: TxType;
    fundsSource?: FundsSource;
    amount?: number;
    merchant?: string;
    description?: string;
    categoryId?: string | null;
    occurredAt?: string;
    installmentMonths?: number;
    firstPaymentPaidNow?: boolean;
  } | null;

  if (!body?.accountId || !body.amount || body.amount <= 0) {
    return NextResponse.json({ error: 'Укажите счёт и сумму больше 0' }, { status: 400 });
  }

  const snap = await financeRepo.getSnapshot();
  const acc = snap.accounts.find((a) => a.id === body.accountId);
  if (!acc) {
    return NextResponse.json({ error: 'Счёт не найден' }, { status: 404 });
  }

  const txType: TxType = body.txType ?? 'expense';
  const fundsSource: FundsSource =
    acc.bank_code === 'yandex_split' ? 'credit' : (body.fundsSource ?? 'own');
  const occurredAt = body.occurredAt ? new Date(body.occurredAt).toISOString() : new Date().toISOString();
  const merchant = (body.merchant || '').trim() || (txType === 'transfer' ? 'Перевод между счетами' : 'Операция');

  let categoryId = body.categoryId ?? null;
  if (txType === 'transfer' && !categoryId) {
    categoryId = snap.categories.find((c) => c.slug === 'transfer')?.id ?? null;
  }

  const result = await financeRepo.createTransaction({
    accountId: acc.id,
    transferToAccountId: body.transferToAccountId ?? null,
    txType,
    fundsSource,
    amount: Number(body.amount),
    merchant,
    description: body.description ?? '',
    categoryId,
    occurredAt,
    source: 'manual',
    dedupHash: computeDedupHash({
      bankCode: acc.bank_code,
      occurredAt,
      amount: Number(body.amount),
      txType,
      merchant,
    }),
    needsReview: false,
    installmentMonths: body.installmentMonths,
    firstPaymentPaidNow: body.firstPaymentPaidNow,
  });

  return NextResponse.json({ ok: true, ...result }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as {
    id?: string;
    categoryId?: string | null;
  } | null;

  if (!body?.id) {
    return NextResponse.json({ error: 'Не указан id операции' }, { status: 400 });
  }

  await financeRepo.updateTransactionCategory(body.id, body.categoryId ?? null);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const id = req.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Не указан id' }, { status: 400 });
  }
  await financeRepo.deleteTransaction(id);
  return NextResponse.json({ ok: true });
}
