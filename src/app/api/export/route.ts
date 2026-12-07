import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth/guard';
import { financeRepo } from '@/lib/db/repository';

export async function GET(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const format = req.nextUrl.searchParams.get('format') || 'json';
  const snap = await financeRepo.getSnapshot();
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (format === 'csv') {
    const accMap = new Map(snap.accounts.map((a) => [a.id, a.name]));
    const catMap = new Map(snap.categories.map((c) => [c.id, c.name]));

    const header = [
      'ID',
      'Дата',
      'Счёт',
      'Тип',
      'Средства',
      'Сумма',
      'Остаток после',
      'Мерчант',
      'Категория',
      'Источник ввода',
      'Комментарий',
    ].join(';');

    const lines = snap.transactions.map((tx) => {
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      return [
        tx.id,
        tx.occurred_at,
        esc(accMap.get(tx.account_id) ?? tx.account_id),
        tx.tx_type,
        tx.funds_source,
        tx.amount.toFixed(2),
        tx.balance_after !== null ? tx.balance_after.toFixed(2) : '',
        esc(tx.merchant),
        esc(tx.category_id ? catMap.get(tx.category_id) ?? '' : ''),
        tx.source,
        esc(tx.description),
      ].join(';');
    });

    const csv = '\uFEFF' + [header, ...lines].join('\r\n');
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="moiraskhody-backup-${dateStamp}.csv"`,
      },
    });
  }

  const backup = {
    exportedAt: new Date().toISOString(),
    app: 'МоиРасходы PWA',
    accounts: snap.accounts,
    categories: snap.categories,
    transactions: snap.transactions,
    installment_plans: snap.installment_plans,
    installment_payments: snap.installment_payments,
  };

  return new NextResponse(JSON.stringify(backup, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="moiraskhody-backup-${dateStamp}.json"`,
    },
  });
}
