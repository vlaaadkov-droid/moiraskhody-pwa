import { randomUUID } from 'node:crypto';
import type {
  BankCode,
  InstallmentFrequency,
  InstallmentPayment,
  InstallmentPlan,
} from '@/types/finance';
import { roundMoney } from './balances';

function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function addMonthsISO(dateStr: string, months: number): string {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  const origDay = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  // Clamp end-of-month overflow (e.g. Jan 31 + 1 month -> Feb 28/29)
  if (d.getUTCDate() !== origDay) {
    d.setUTCDate(0);
  }
  return d.toISOString().slice(0, 10);
}

export interface CreateInstallmentScheduleInput {
  accountId: string;
  bankCode: BankCode;
  title: string;
  totalAmount: number;
  monthsCount: number; // Yandex Split: 2, 4, 6; Halva: 1..12
  startDate: string; // YYYY-MM-DD
  sourceTransactionId?: string | null;
  firstPaymentPaidNow?: boolean; // Yandex Split typically charges first tranche immediately
}

/**
 * Generates an installment plan and its payment tranches.
 * - Yandex Split 2 months -> 4 biweekly payments (every 14 days).
 * - Yandex Split 4 or 6 months -> 4 or 6 monthly payments.
 * - Halva -> N monthly payments (first due in 1 month).
 */
export function buildInstallmentSchedule(input: CreateInstallmentScheduleInput): {
  plan: InstallmentPlan;
  payments: InstallmentPayment[];
} {
  const planId = randomUUID();
  const isSplit2Months = input.bankCode === 'yandex_split' && input.monthsCount === 2;
  const frequency: InstallmentFrequency = isSplit2Months ? 'biweekly' : 'monthly';
  const totalTranches = isSplit2Months ? 4 : Math.max(1, input.monthsCount);

  const baseAmount = Math.floor((input.totalAmount / totalTranches) * 100) / 100;
  const remainder = roundMoney(input.totalAmount - baseAmount * totalTranches);

  const payments: InstallmentPayment[] = [];
  const nowIso = new Date().toISOString();

  for (let i = 0; i < totalTranches; i++) {
    const paymentNumber = i + 1;
    let dueDate: string;

    if (input.bankCode === 'yandex_split') {
      if (frequency === 'biweekly') {
        dueDate = addDaysISO(input.startDate, i * 14);
      } else {
        dueDate = addMonthsISO(input.startDate, i);
      }
    } else {
      // Halva: first monthly installment payment starts 1 month after purchase
      dueDate = addMonthsISO(input.startDate, i + 1);
    }

    const amount = paymentNumber === totalTranches ? roundMoney(baseAmount + remainder) : baseAmount;
    const isPaidNow = Boolean(input.firstPaymentPaidNow && i === 0);

    payments.push({
      id: randomUUID(),
      plan_id: planId,
      payment_number: paymentNumber,
      due_date: dueDate,
      amount,
      status: isPaidNow ? 'paid' : 'upcoming',
      paid_at: isPaidNow ? nowIso : null,
      paid_from_account_id: null,
      payment_transaction_id: null,
    });
  }

  const allPaid = payments.every((p) => p.status === 'paid');

  const plan: InstallmentPlan = {
    id: planId,
    account_id: input.accountId,
    title: input.title,
    total_amount: roundMoney(input.totalAmount),
    months_count: input.monthsCount,
    payment_frequency: frequency,
    start_date: input.startDate,
    status: allPaid ? 'completed' : 'active',
    source_transaction_id: input.sourceTransactionId ?? null,
    created_at: nowIso,
  };

  return { plan, payments };
}
