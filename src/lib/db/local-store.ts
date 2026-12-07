import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  Account,
  AppSecurity,
  CategorizationRule,
  Category,
  IngestLog,
  InstallmentPayment,
  InstallmentPlan,
  LocalDatabaseSchema,
  Transaction,
} from '@/types/finance';
import { buildInstallmentSchedule } from '@/lib/finance/installments';
import { computeDedupHash } from '@/lib/parsers/dedup';

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'local-db.json');

function isoDaysOffset(daysOffset: number, hour = 14, min = 30): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  d.setUTCHours(hour - 3, min, 0, 0);
  return d.toISOString();
}

function dateDaysOffset(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function createInitialSeed(): LocalDatabaseSchema {
  const now = new Date().toISOString();

  const accounts: Account[] = [
    {
      id: '11111111-1111-4111-8111-000000000001',
      slug: 'sber',
      name: 'Сбербанк',
      bank_code: 'sber',
      account_type: 'debit',
      last4: '4276',
      currency: 'RUB',
      own_balance: 94250.5,
      credit_limit_total: 0,
      credit_limit_used: 0,
      color_hex: '#10B981',
      sort_order: 1,
      is_archived: false,
      updated_at: now,
    },
    {
      id: '11111111-1111-4111-8111-000000000002',
      slug: 'alfa',
      name: 'Альфа-Банк',
      bank_code: 'alfa',
      account_type: 'debit',
      last4: '5589',
      currency: 'RUB',
      own_balance: 52400.0,
      credit_limit_total: 0,
      credit_limit_used: 0,
      color_hex: '#EF4444',
      sort_order: 2,
      is_archived: false,
      updated_at: now,
    },
    {
      id: '11111111-1111-4111-8111-000000000003',
      slug: 'halva',
      name: 'Халва (Совкомбанк)',
      bank_code: 'halva',
      account_type: 'hybrid',
      last4: '8814',
      currency: 'RUB',
      own_balance: 21300.0,
      credit_limit_total: 150000.0,
      credit_limit_used: 38000.0,
      color_hex: '#F97316',
      sort_order: 3,
      is_archived: false,
      updated_at: now,
    },
    {
      id: '11111111-1111-4111-8111-000000000004',
      slug: 'yandex_pay',
      name: 'Яндекс Пэй',
      bank_code: 'yandex_pay',
      account_type: 'debit',
      last4: '9901',
      currency: 'RUB',
      own_balance: 16570.0,
      credit_limit_total: 0,
      credit_limit_used: 0,
      color_hex: '#FACC15',
      sort_order: 4,
      is_archived: false,
      updated_at: now,
    },
    {
      id: '11111111-1111-4111-8111-000000000005',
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
      is_archived: false,
      updated_at: now,
    },
  ];

  const categories: Category[] = [
    { id: '22222222-2222-4222-8222-000000000001', slug: 'groceries', name: 'Продукты', icon: 'ShoppingBasket', color_hex: '#10B981', kind: 'expense', monthly_budget: 35000 },
    { id: '22222222-2222-4222-8222-000000000002', slug: 'transport', name: 'Транспорт и такси', icon: 'Car', color_hex: '#38BDF8', kind: 'expense', monthly_budget: 12000 },
    { id: '22222222-2222-4222-8222-000000000003', slug: 'cafes', name: 'Кафе и рестораны', icon: 'Utensils', color_hex: '#F59E0B', kind: 'expense', monthly_budget: 15000 },
    { id: '22222222-2222-4222-8222-000000000004', slug: 'shopping', name: 'Маркетплейсы', icon: 'ShoppingBag', color_hex: '#A855F7', kind: 'expense', monthly_budget: 25000 },
    { id: '22222222-2222-4222-8222-000000000005', slug: 'bills', name: 'ЖКХ и связь', icon: 'Receipt', color_hex: '#64748B', kind: 'expense', monthly_budget: 10000 },
    { id: '22222222-2222-4222-8222-000000000006', slug: 'health', name: 'Здоровье и аптеки', icon: 'HeartPulse', color_hex: '#EC4899', kind: 'expense', monthly_budget: 8000 },
    { id: '22222222-2222-4222-8222-000000000007', slug: 'entertainment', name: 'Подписки и досуг', icon: 'Sparkles', color_hex: '#6366F1', kind: 'expense', monthly_budget: 7000 },
    { id: '22222222-2222-4222-8222-000000000008', slug: 'salary', name: 'Доходы и зарплата', icon: 'Wallet', color_hex: '#22C55E', kind: 'income', monthly_budget: null },
    { id: '22222222-2222-4222-8222-000000000009', slug: 'cashback', name: 'Кэшбэк и проценты', icon: 'Gift', color_hex: '#14B8A6', kind: 'income', monthly_budget: null },
    { id: '22222222-2222-4222-8222-000000000010', slug: 'transfer', name: 'Перевод между счетами', icon: 'ArrowLeftRight', color_hex: '#94A3B8', kind: 'transfer', monthly_budget: null },
  ];

  const categorization_rules: CategorizationRule[] = [
    { id: randomUUID(), pattern: 'сбп|перевод между|перевод себе|пополнение карты', match_type: 'regex', category_id: categories[9].id, priority: 5, is_active: true },
    { id: randomUUID(), pattern: 'пятерочк|магнит|вкусвилл|перекрест|лента|самокат|яндекс\\.?лавка', match_type: 'regex', category_id: categories[0].id, priority: 10, is_active: true },
    { id: randomUUID(), pattern: 'яндекс\\.?такси|uber|метро|ржд|азс|лукойл|газпромнефт', match_type: 'regex', category_id: categories[1].id, priority: 20, is_active: true },
    { id: randomUUID(), pattern: 'кофе|coffee|додо|вкусно и точка|ресторан|яндекс\\.?еда|surf', match_type: 'regex', category_id: categories[2].id, priority: 30, is_active: true },
    { id: randomUUID(), pattern: 'ozon|озон|wildberries|wb|яндекс\\.?маркет|dns|днс|м\\.?видео', match_type: 'regex', category_id: categories[3].id, priority: 40, is_active: true },
    { id: randomUUID(), pattern: 'мтс|билайн|мегафон|tele2|ростелеком|мосэнерго|жкх', match_type: 'regex', category_id: categories[4].id, priority: 50, is_active: true },
    { id: randomUUID(), pattern: 'аптека|горздрав|ригла|инвитро|клиника', match_type: 'regex', category_id: categories[5].id, priority: 60, is_active: true },
    { id: randomUUID(), pattern: 'кинопоиск|яндекс\\.?плюс|spotify|steam|кино', match_type: 'regex', category_id: categories[6].id, priority: 70, is_active: true },
    { id: randomUUID(), pattern: 'зарплата|аванс|выплата', match_type: 'regex', category_id: categories[7].id, priority: 80, is_active: true },
    { id: randomUUID(), pattern: 'кэшбэк|кешбэк|процент на остаток', match_type: 'regex', category_id: categories[8].id, priority: 85, is_active: true },
  ];

  const makeTx = (
    accountIdx: number,
    txType: Transaction['tx_type'],
    fundsSource: Transaction['funds_source'],
    amount: number,
    merchant: string,
    catIdx: number | null,
    daysOffset: number,
    hour: number,
    options?: {
      transferToIdx?: number;
      balanceAfter?: number | null;
      needsReview?: boolean;
      source?: Transaction['source'];
      description?: string;
    }
  ): Transaction => {
    const acc = accounts[accountIdx];
    const occurredAt = isoDaysOffset(daysOffset, hour, 15);
    return {
      id: randomUUID(),
      account_id: acc.id,
      transfer_to_account_id: options?.transferToIdx !== undefined ? accounts[options.transferToIdx].id : null,
      tx_type: txType,
      funds_source: fundsSource,
      amount,
      balance_after: options?.balanceAfter ?? null,
      merchant,
      description: options?.description ?? '',
      category_id: catIdx !== null ? categories[catIdx].id : null,
      occurred_at: occurredAt,
      source: options?.source ?? 'manual',
      dedup_hash: computeDedupHash({
        bankCode: acc.bank_code,
        occurredAt,
        amount,
        txType,
        merchant,
      }),
      needs_review: options?.needsReview ?? false,
      raw_payload: null,
      created_at: occurredAt,
    };
  };

  const transactions: Transaction[] = [
    makeTx(0, 'expense', 'own', 2340.5, 'ВкусВилл', 0, 0, 18, { balanceAfter: 94250.5, source: 'webhook' }),
    makeTx(3, 'expense', 'own', 490, 'Яндекс Такси', 1, 0, 13, { balanceAfter: 16570, source: 'webhook' }),
    makeTx(1, 'expense', 'own', 4850, 'Ozon', 3, -1, 20, { balanceAfter: 52400 }),
    makeTx(0, 'transfer', 'own', 10000, 'СБП перевод на Яндекс Пэй', 9, -1, 11, { transferToIdx: 3, description: 'Пополнение карты' }),
    makeTx(2, 'expense', 'credit', 24000, 'DNS — Монитор 27"', 3, -2, 16, { description: 'Рассрочка на 6 мес.' }),
    makeTx(1, 'expense', 'own', 680, 'Surf Coffee', 2, -2, 10),
    makeTx(0, 'income', 'own', 125000, 'Зарплата за месяц', 7, -4, 15),
    makeTx(2, 'expense', 'own', 1890, 'Пятёрочка', 0, -5, 19, { balanceAfter: 21300 }),
    makeTx(1, 'expense', 'own', 3200, 'МТС и Интернет', 4, -7, 12),
    makeTx(0, 'expense', 'own', 1450, 'Аптека Ригла', 5, -9, 17, { needsReview: false }),
    makeTx(3, 'expense', 'own', 399, 'Яндекс Плюс', 6, -12, 9),
    makeTx(1, 'income', 'own', 2450, 'Кэшбэк Альфа-Банк', 8, -14, 10),
    makeTx(0, 'expense', 'own', 4200, 'ИП Смирнов А.В.', null, 0, 11, { needsReview: true, source: 'webhook', description: 'Пуш-уведомление без категории' }),
  ];

  // Build realistic active schedules for Yandex Split (2 and 4 months) & Halva (6 months)
  const split1 = buildInstallmentSchedule({
    accountId: accounts[4].id,
    bankCode: 'yandex_split',
    title: 'Яндекс Маркет — Наушники Sony',
    totalAmount: 16000,
    monthsCount: 4,
    startDate: dateDaysOffset(-25),
    firstPaymentPaidNow: true,
  });

  const split2 = buildInstallmentSchedule({
    accountId: accounts[4].id,
    bankCode: 'yandex_split',
    title: 'Яндекс Еда / Лавка — Сплит 2 мес.',
    totalAmount: 7200,
    monthsCount: 2,
    startDate: dateDaysOffset(-10),
    firstPaymentPaidNow: true,
  });

  const halvaPlan = buildInstallmentSchedule({
    accountId: accounts[2].id,
    bankCode: 'halva',
    title: 'DNS — Монитор 27"',
    totalAmount: 24000,
    monthsCount: 6,
    startDate: dateDaysOffset(-2),
    firstPaymentPaidNow: false,
  });

  // Also ensure upcoming payments exist within 30 days
  const installment_plans: InstallmentPlan[] = [split1.plan, split2.plan, halvaPlan.plan];
  const installment_payments: InstallmentPayment[] = [
    ...split1.payments,
    ...split2.payments,
    ...halvaPlan.payments,
  ];

  const app_security: AppSecurity = {
    id: 1,
    pin_hash: null,
    pin_salt: null,
    webauthn_credentials: [],
    theme_accent: 'emerald',
    updated_at: now,
  };

  return {
    accounts,
    categories,
    categorization_rules,
    transactions,
    installment_plans,
    installment_payments,
    ingest_logs: [],
    app_security,
  };
}

let writeQueue = Promise.resolve();

export async function readLocalDb(): Promise<LocalDatabaseSchema> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    return JSON.parse(raw) as LocalDatabaseSchema;
  } catch {
    const seed = createInitialSeed();
    await fs.writeFile(DATA_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
}

export async function mutateLocalDb<T>(
  mutator: (db: LocalDatabaseSchema) => Promise<T> | T
): Promise<T> {
  const run = async () => {
    const db = await readLocalDb();
    const result = await mutator(db);
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
    return result;
  };

  const next = writeQueue.then(run, run);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}
