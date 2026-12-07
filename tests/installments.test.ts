import { describe, expect, it } from 'vitest';
import { applyTransactionToAccounts, computeDashboardKPIs } from '@/lib/finance/balances';
import { buildInstallmentSchedule } from '@/lib/finance/installments';
import type { Account, Transaction } from '@/types/finance';

const baseAccounts: Account[] = [
  {
    id: 'sber',
    slug: 'sber',
    name: 'Сбербанк',
    bank_code: 'sber',
    account_type: 'debit',
    last4: '4276',
    currency: 'RUB',
    own_balance: 100000,
    credit_limit_total: 0,
    credit_limit_used: 0,
    color_hex: '#10B981',
    sort_order: 1,
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'alfa',
    slug: 'alfa',
    name: 'Альфа-Банк',
    bank_code: 'alfa',
    account_type: 'debit',
    last4: '5589',
    currency: 'RUB',
    own_balance: 50000,
    credit_limit_total: 0,
    credit_limit_used: 0,
    color_hex: '#EF4444',
    sort_order: 2,
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'halva',
    slug: 'halva',
    name: 'Халва',
    bank_code: 'halva',
    account_type: 'hybrid',
    last4: '8814',
    currency: 'RUB',
    own_balance: 10000,
    credit_limit_total: 150000,
    credit_limit_used: 30000,
    color_hex: '#F97316',
    sort_order: 3,
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'yandex_pay',
    slug: 'yandex_pay',
    name: 'Яндекс Пэй',
    bank_code: 'yandex_pay',
    account_type: 'debit',
    last4: '9901',
    currency: 'RUB',
    own_balance: 5000,
    credit_limit_total: 0,
    credit_limit_used: 0,
    color_hex: '#FACC15',
    sort_order: 4,
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'yandex_split',
    slug: 'yandex_split',
    name: 'Яндекс Сплит',
    bank_code: 'yandex_split',
    account_type: 'bnpl',
    last4: '',
    currency: 'RUB',
    own_balance: 0,
    credit_limit_total: 0,
    credit_limit_used: 0,
    color_hex: '#8B5CF6',
    sort_order: 5,
    updated_at: '2026-12-01T00:00:00Z',
  },
];

describe('installments & KPI balance math', () => {
  it('generates 4 biweekly tranches for 2-month Yandex Split and preserves total sum', () => {
    const { plan, payments } = buildInstallmentSchedule({
      accountId: 'yandex_split',
      bankCode: 'yandex_split',
      title: 'Яндекс Маркет',
      totalAmount: 10000.01,
      monthsCount: 2,
      startDate: '2026-12-01',
      firstPaymentPaidNow: true,
    });

    expect(plan.payment_frequency).toBe('biweekly');
    expect(payments).toHaveLength(4);
    expect(payments[0].status).toBe('paid');
    expect(payments[1].due_date).toBe('2026-12-15');
    const sum = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
    expect(sum).toBe(10000.01);
  });

  it('generates 4 or 6 monthly tranches for 4/6-month Yandex Split', () => {
    const res4 = buildInstallmentSchedule({
      accountId: 'yandex_split',
      bankCode: 'yandex_split',
      title: 'Split 4',
      totalAmount: 16000,
      monthsCount: 4,
      startDate: '2026-12-01',
    });
    expect(res4.plan.payment_frequency).toBe('monthly');
    expect(res4.payments).toHaveLength(4);

    const res6 = buildInstallmentSchedule({
      accountId: 'yandex_split',
      bankCode: 'yandex_split',
      title: 'Split 6',
      totalAmount: 24000,
      monthsCount: 6,
      startDate: '2026-12-01',
    });
    expect(res6.payments).toHaveLength(6);
  });

  it('separates own funds from credit limits and excludes transfers from expense totals', () => {
    const { plan, payments } = buildInstallmentSchedule({
      accountId: 'yandex_split',
      bankCode: 'yandex_split',
      title: 'Наушники',
      totalAmount: 12000,
      monthsCount: 4,
      startDate: '2026-12-05',
      firstPaymentPaidNow: true,
    });

    const txs: Transaction[] = [
      {
        id: 't1',
        account_id: 'sber',
        transfer_to_account_id: 'alfa',
        tx_type: 'transfer',
        funds_source: 'own',
        amount: 20000,
        balance_after: null,
        merchant: 'Перевод на Альфу',
        description: '',
        category_id: null,
        occurred_at: '2026-12-06T12:00:00Z',
        source: 'manual',
        dedup_hash: null,
        needs_review: false,
        raw_payload: null,
        created_at: '2026-12-06T12:00:00Z',
      },
      {
        id: 't2',
        account_id: 'sber',
        transfer_to_account_id: null,
        tx_type: 'expense',
        funds_source: 'own',
        amount: 3500,
        balance_after: null,
        merchant: 'Продукты',
        description: '',
        category_id: null,
        occurred_at: '2026-12-06T14:00:00Z',
        source: 'manual',
        dedup_hash: null,
        needs_review: false,
        raw_payload: null,
        created_at: '2026-12-06T14:00:00Z',
      },
    ];

    const kpis = computeDashboardKPIs(
      baseAccounts,
      txs,
      [plan],
      payments,
      new Date('2026-12-07T00:00:00Z')
    );

    // 100000 + 50000 + 10000 + 5000 = 165000 (Halva credit limit NOT mixed in)
    expect(kpis.realOwnBalance).toBe(165000);
    // 150000 - 30000 = 120000
    expect(kpis.availableCreditLimit).toBe(120000);
    // Only tranche #2 (2027-01-05) falls within 30 days of 2026-12-07
    expect(kpis.upcoming30dPayments).toBe(3000);
    // Transfer of 20 000 does NOT inflate monthlyExpenseOwn
    expect(kpis.monthlyExpenseOwn).toBe(3500);
  });

  it('repays Halva credit limit first when transferring money onto Halva', () => {
    const afterTransfer = applyTransactionToAccounts(baseAccounts, {
      accountId: 'sber',
      transferToAccountId: 'halva',
      txType: 'transfer',
      fundsSource: 'own',
      amount: 35000,
    });
    const sber = afterTransfer.find((a) => a.slug === 'sber')!;
    const halva = afterTransfer.find((a) => a.slug === 'halva')!;

    expect(sber.own_balance).toBe(65000);
    // 30 000 debt cleared, remaining 5 000 added to own_balance (10 000 + 5 000 = 15 000)
    expect(halva.credit_limit_used).toBe(0);
    expect(halva.own_balance).toBe(15000);
  });
});
