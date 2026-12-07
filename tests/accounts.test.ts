import { describe, expect, it } from 'vitest';
import { computeDashboardKPIs } from '@/lib/finance/balances';
import type { Account, Transaction } from '@/types/finance';

const makeAcc = (
  id: string,
  slug: string,
  bank_code: Account['bank_code'],
  own_balance: number,
  is_archived = false
): Account => ({
  id,
  slug,
  name: slug,
  bank_code,
  account_type: bank_code === 'halva' ? 'hybrid' : bank_code === 'yandex_split' ? 'bnpl' : 'debit',
  last4: '1111',
  currency: 'RUB',
  own_balance,
  credit_limit_total: bank_code === 'halva' ? 100000 : 0,
  credit_limit_used: bank_code === 'halva' ? 20000 : 0,
  color_hex: '#10B981',
  sort_order: 1,
  is_archived,
  updated_at: '2026-12-08T00:00:00Z',
});

describe('multi-card & soft-archive KPI calculations', () => {
  it('sums own balances across multiple cards of the same bank', () => {
    const accounts: Account[] = [
      makeAcc('1', 'sber', 'sber', 50000),
      makeAcc('2', 'sber-salary', 'sber', 80000),
      makeAcc('3', 'alfa', 'alfa', 25000),
      makeAcc('4', 'alfa-2', 'alfa', 15000),
    ];

    const kpis = computeDashboardKPIs(accounts, [], [], []);
    expect(kpis.realOwnBalance).toBe(170000);
  });

  it('excludes archived cards from KPIs while preserving historical transaction totals', () => {
    const accounts: Account[] = [
      makeAcc('1', 'sber', 'sber', 50000, false),
      makeAcc('2', 'sber-old', 'sber', 99000, true), // archived!
    ];
    const nowMonth = new Date().toISOString().slice(0, 7);
    const txs: Transaction[] = [
      {
        id: 't1',
        account_id: '2',
        transfer_to_account_id: null,
        tx_type: 'expense',
        funds_source: 'own',
        amount: 2500,
        balance_after: null,
        merchant: 'Пятёрочка',
        description: '',
        category_id: null,
        occurred_at: `${nowMonth}-05T12:00:00Z`,
        source: 'manual',
        dedup_hash: null,
        needs_review: false,
        raw_payload: null,
        created_at: `${nowMonth}-05T12:00:00Z`,
      },
    ];

    const kpis = computeDashboardKPIs(accounts, txs, [], []);
    expect(kpis.realOwnBalance).toBe(50000);
    expect(kpis.monthlyExpenseOwn).toBe(2500);
  });
});
