import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth/guard';
import { financeRepo } from '@/lib/db/repository';
import { roundMoney } from '@/lib/finance/balances';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const { slug } = await context.params;
  const snap = await financeRepo.getSnapshot();
  const account = snap.accounts.find((a) => a.slug === slug);

  if (!account) {
    return NextResponse.json({ error: 'Счёт не найден' }, { status: 404 });
  }

  const accountTransactions = snap.transactions
    .filter((t) => t.account_id === account.id || t.transfer_to_account_id === account.id)
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

  const chronological = [...accountTransactions].reverse();
  let running = account.own_balance;
  const pointsBackward: { date: string; balance: number }[] = [];
  for (const tx of accountTransactions) {
    const label = new Date(tx.occurred_at).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
    });
    const ptBalance = tx.balance_after !== null ? tx.balance_after : running;
    pointsBackward.push({ date: label, balance: roundMoney(ptBalance) });
    if (tx.tx_type === 'income' || tx.transfer_to_account_id === account.id) {
      running = roundMoney(running - tx.amount);
    } else if (tx.funds_source === 'own') {
      running = roundMoney(running + tx.amount);
    }
  }
  const balanceHistory = pointsBackward.reverse();
  if (balanceHistory.length === 0 && chronological.length === 0) {
    balanceHistory.push({ date: 'Сегодня', balance: account.own_balance });
  }

  const plans = snap.installment_plans.filter((p) => p.account_id === account.id);
  const planIds = new Set(plans.map((p) => p.id));
  const payments = snap.installment_payments
    .filter((p) => planIds.has(p.plan_id))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  return NextResponse.json({
    account,
    allAccounts: snap.accounts.filter((a) => !a.is_archived),
    categories: snap.categories,
    transactions: accountTransactions,
    balanceHistory,
    plans,
    payments,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const { slug } = await context.params;
  const body = (await req.json().catch(() => null)) as {
    isArchived?: boolean;
    name?: string;
    last4?: string;
  } | null;

  if (!body) {
    return NextResponse.json({ error: 'Некорректное тело запроса' }, { status: 400 });
  }

  const updated = await financeRepo.updateAccount(slug, body);
  if (!updated) {
    return NextResponse.json({ error: 'Карта не найдена' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, account: updated });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const { slug } = await context.params;
  const updated = await financeRepo.updateAccount(slug, { isArchived: true });
  if (!updated) {
    return NextResponse.json({ error: 'Карта не найдена' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, account: updated });
}
