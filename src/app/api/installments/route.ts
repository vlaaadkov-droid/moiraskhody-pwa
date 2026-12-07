import { NextResponse, type NextRequest } from 'next/server';
import { requireAuth } from '@/lib/auth/guard';
import { financeRepo } from '@/lib/db/repository';

export async function GET(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const snap = await financeRepo.getSnapshot();
  const accMap = new Map(snap.accounts.map((a) => [a.id, a]));
  const planMap = new Map(snap.installment_plans.map((p) => [p.id, p]));

  const paymentCounts = new Map<string, number>();
  for (const p of snap.installment_payments) {
    paymentCounts.set(p.plan_id, (paymentCounts.get(p.plan_id) ?? 0) + 1);
  }

  const upcoming = snap.installment_payments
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
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  return NextResponse.json({
    plans: snap.installment_plans,
    payments: upcoming,
    accounts: snap.accounts,
  });
}

export async function PATCH(req: NextRequest) {
  const denied = await requireAuth(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as {
    paymentId?: string;
    paidFromAccountId?: string;
  } | null;

  if (!body?.paymentId) {
    return NextResponse.json({ error: 'Не указан paymentId' }, { status: 400 });
  }

  const updated = await financeRepo.markInstallmentPaymentPaid(body.paymentId, body.paidFromAccountId);
  if (!updated) {
    return NextResponse.json({ error: 'Платёж не найден' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, payment: updated });
}
