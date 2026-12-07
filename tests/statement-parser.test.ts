import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import type { Account, CategorizationRule, Category } from '@/types/finance';
import { parseStatementFile } from '@/lib/parsers/statement-parser';

const accounts: Account[] = [
  {
    id: 'acc-sber',
    slug: 'sber',
    name: 'Сбербанк',
    bank_code: 'sber',
    account_type: 'debit',
    last4: '4276',
    currency: 'RUB',
    own_balance: 50000,
    credit_limit_total: 0,
    credit_limit_used: 0,
    color_hex: '#10B981',
    sort_order: 1,
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'acc-alfa',
    slug: 'alfa',
    name: 'Альфа-Банк',
    bank_code: 'alfa',
    account_type: 'debit',
    last4: '5589',
    currency: 'RUB',
    own_balance: 20000,
    credit_limit_total: 0,
    credit_limit_used: 0,
    color_hex: '#EF4444',
    sort_order: 2,
    updated_at: '2026-12-01T00:00:00Z',
  },
];

const categories: Category[] = [
  {
    id: 'cat-food',
    slug: 'groceries',
    name: 'Продукты',
    icon: 'ShoppingBasket',
    color_hex: '#10B981',
    kind: 'expense',
    monthly_budget: 30000,
  },
  {
    id: 'cat-tr',
    slug: 'transfer',
    name: 'Перевод между счетами',
    icon: 'ArrowLeftRight',
    color_hex: '#94A3B8',
    kind: 'transfer',
    monthly_budget: null,
  },
];

const rules: CategorizationRule[] = [
  {
    id: 'rule-1',
    pattern: 'пятерочк|вкусвилл',
    match_type: 'regex',
    category_id: 'cat-food',
    priority: 10,
    is_active: true,
  },
];

describe('parseStatementFile', () => {
  it('parses CSV statement, categorizes merchants, marks transfers, and detects duplicates', async () => {
    const csv = [
      'Дата;Описание;Сумма;Остаток',
      '05.12.2026 14:20;ПЯТЕРОЧКА 4512;-1 450,50;48 549,50',
      '05.12.2026 16:00;СБП перевод между своими счетами;-5 000,00;43 549,50',
    ].join('\n');

    const firstPass = await parseStatementFile({
      fileName: 'sber_export.csv',
      buffer: Buffer.from(csv, 'utf8'),
      accounts,
      categories,
      rules,
      existingDedupHashes: new Set(),
    });

    expect(firstPass.detectedBank).toBe('sber');
    expect(firstPass.totalCount).toBe(2);
    expect(firstPass.duplicateCount).toBe(0);
    expect(firstPass.transferCount).toBe(1);
    expect(firstPass.rows[0].categoryId).toBe('cat-food');
    expect(firstPass.rows[0].amount).toBe(1450.5);
    expect(firstPass.rows[0].balanceAfter).toBe(48549.5);
    expect(firstPass.rows[1].isTransfer).toBe(true);
    expect(firstPass.rows[1].txType).toBe('transfer');

    // Second upload with overlapping period detects duplicates
    const existingHashes = new Set(firstPass.rows.map((r) => r.dedupHash));
    const secondPass = await parseStatementFile({
      fileName: 'sber_export_overlap.csv',
      buffer: Buffer.from(csv, 'utf8'),
      accounts,
      categories,
      rules,
      existingDedupHashes: existingHashes,
    });

    expect(secondPass.duplicateCount).toBe(2);
    expect(secondPass.rows.every((r) => r.isDuplicate)).toBe(true);
  });

  it('parses XLSX Alfa-Bank export with separate debit/credit columns', async () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Выписка Альфа-Банк'],
      ['Дата', 'Назначение', 'Расход', 'Приход'],
      ['06.12.2026', 'ВкусВилл', '920.00', ''],
      ['06.12.2026', 'Кэшбэк', '', '1500.00'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const parsed = await parseStatementFile({
      fileName: 'alfa_statement.xlsx',
      buffer: buf,
      accounts,
      categories,
      rules,
      existingDedupHashes: new Set(),
    });

    expect(parsed.detectedBank).toBe('alfa');
    expect(parsed.totalCount).toBe(2);
    expect(parsed.rows[0].txType).toBe('expense');
    expect(parsed.rows[0].categoryId).toBe('cat-food');
    expect(parsed.rows[1].txType).toBe('income');
    expect(parsed.rows[1].amount).toBe(1500);
  });
});
