import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth/guard';
import { financeRepo } from '@/lib/db/repository';
import { computeDashboardKPIs, roundMoney } from '@/lib/finance/balances';
import type { CategoryBreakdownItem, MonthlyTrendPoint, UpcomingPaymentItem } from '@/types/finance';

const MONTH_LABELS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

export async function GET(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const period = req.nextUrl.searchParams.get('period') || 'month'; // week | month | year
  const snap = await financeRepo.getSnapshot();
  const kpis = computeDashboardKPIs(
    snap.accounts,
    snap.transactions,
    snap.installment_plans,
    snap.installment_payments
  );

  const now = new Date();
  let cutoffMs = 0;
  if (period === 'week') cutoffMs = now.getTime() - 7 * 86400_000;
  else if (period === 'month') cutoffMs = now.getTime() - 30 * 86400_000;
  else if (period === 'year') cutoffMs = now.getTime() - 365 * 86400_000;

  const catMap = new Map(snap.categories.map((c) => [c.id, c]));
  const spendByCat = new Map<string, number>();
  let totalPeriodSpend = 0;

  for (const tx of snap.transactions) {
    if (tx.tx_type !== 'expense' && tx.tx_type !== 'installment_payment') continue;
    if (cutoffMs && new Date(tx.occurred_at).getTime() < cutoffMs) continue;
    const key = tx.category_id ?? 'uncategorized';
    spendByCat.set(key, (spendByCat.get(key) ?? 0) + tx.amount);
    totalPeriodSpend += tx.amount;
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(spendByCat.entries())
    .map(([key, amount]) => {
      const cat = key !== 'uncategorized' ? catMap.get(key) : undefined;
      return {
        categoryId: cat?.id ?? null,
        slug: cat?.slug ?? 'other',
        name: cat?.name ?? 'Без категории',
        colorHex: cat?.color_hex ?? '#64748B',
        icon: cat?.icon ?? 'Tag',
        amount: roundMoney(amount),
        percent: totalPeriodSpend > 0 ? Math.round((amount / totalPeriodSpend) * 100) : 0,
        budget: cat?.monthly_budget ?? null,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  // 6-month dynamics trend (excluding transfers!)
  const monthlyTrend: MonthlyTrendPoint[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    const label = MONTH_LABELS[d.getUTCMonth()];
    let expense = 0;
    let income = 0;
    for (const tx of snap.transactions) {
      if (!tx.occurred_at.startsWith(key)) continue;
      if (tx.tx_type === 'transfer') continue;
      if (tx.tx_type === 'expense' || tx.tx_type === 'installment_payment') expense += tx.amount;
      if (tx.tx_type === 'income') income += tx.amount;
    }
    monthlyTrend.push({
      monthKey: key,
      label,
      expense: roundMoney(expense),
      income: roundMoney(income),
    });
  }

  const accMap = new Map(snap.accounts.map((a) => [a.id, a]));
  const planMap = new Map(snap.installment_plans.map((p) => [p.id, p]));
  const paymentCounts = new Map<string, number>();
  for (const p of snap.installment_payments) {
    paymentCounts.set(p.plan_id, (paymentCounts.get(p.plan_id) ?? 0) + 1);
  }

  const upcomingPayments: UpcomingPaymentItem[] = snap.installment_payments
    .filter((p) => p.status !== 'paid')
    .map((p) => {
      const plan = planMap.get(p.plan_id);
      const acc = plan ? accMap.get(plan.account_id) : undefined;
      return {
        ...p,
        plan_title: plan?.title ?? 'Рассрочка',
        account_slug: acc?.bank_code ?? 'yandex_split',
        account_name: acc?.name ?? 'Яндекс Сплит',
        total_payments: paymentCounts.get(p.plan_id) ?? 1,
      };
    })
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 8);

  const sortedTx = [...snap.transactions].sort(
    (a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime()
  );

  const sortedAccounts = [...snap.accounts].sort((a, b) => a.sort_order - b.sort_order);

  return NextResponse.json({
    kpis,
    accounts: sortedAccounts.filter((a) => !a.is_archived),
    allAccounts: sortedAccounts,
    categories: snap.categories,
    categoryBreakdown,
    totalPeriodSpend: roundMoney(totalPeriodSpend),
    monthlyTrend,
    upcomingPayments,
    reviewQueue: sortedTx.filter((t) => t.needs_review),
    recentTransactions: sortedTx.slice(0, 12),
    storageMode: financeRepo.storageMode,
  });
}
