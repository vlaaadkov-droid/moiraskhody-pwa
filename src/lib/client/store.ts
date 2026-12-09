'use client';

import type {
  Account,
  AccountType,
  AppSecurity,
  BankCode,
  CategorizationRule,
  Category,
  CategoryBreakdownItem,
  DashboardKPIs,
  FundsSource,
  IngestLog,
  InstallmentPayment,
  InstallmentPlan,
  LocalDatabaseSchema,
  MonthlyTrendPoint,
  ParsedStatementRow,
  ThemeAccent,
  Transaction,
  TxSource,
  TxType,
  UpcomingPaymentItem,
} from '@/types/finance';
import { applyTransactionToAccounts, computeDashboardKPIs, roundMoney } from '@/lib/finance/balances';
import { buildInstallmentSchedule } from '@/lib/finance/installments';
import { generateId } from '@/lib/id';
import { categorizeMerchant, detectIsInternalTransfer } from '@/lib/parsers/categorizer';
import { computeDedupHash, sha256Hex } from '@/lib/parsers/dedup';
import { parseNotificationText } from '@/lib/parsers/notification-parser';
import { parseStatementFile } from '@/lib/parsers/statement-parser';

const DB_STORAGE_KEY = 'moiraskhody_db_v1';
const SESSION_UNLOCK_KEY = 'moiraskhody_unlocked_v1';
const MONTH_LABELS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

const BANK_COLORS: Record<BankCode, string> = {
  sber: '#10B981',
  alfa: '#EF4444',
  halva: '#F97316',
  yandex_pay: '#FACC15',
  yandex_split: '#8B5CF6',
};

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

function createSeedDatabase(): LocalDatabaseSchema {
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
    { id: generateId(), pattern: 'сбп|перевод между|перевод себе|пополнение карты', match_type: 'regex', category_id: categories[9].id, priority: 5, is_active: true },
    { id: generateId(), pattern: 'пятерочк|магнит|вкусвилл|перекрест|лента|самокат|яндекс\\.?лавка', match_type: 'regex', category_id: categories[0].id, priority: 10, is_active: true },
    { id: generateId(), pattern: 'яндекс\\.?такси|uber|метро|ржд|азс|лукойл|газпромнефт', match_type: 'regex', category_id: categories[1].id, priority: 20, is_active: true },
    { id: generateId(), pattern: 'кофе|coffee|додо|вкусно и точка|ресторан|яндекс\\.?еда|surf', match_type: 'regex', category_id: categories[2].id, priority: 30, is_active: true },
    { id: generateId(), pattern: 'ozon|озон|wildberries|wb|яндекс\\.?маркет|dns|днс|м\\.?видео', match_type: 'regex', category_id: categories[3].id, priority: 40, is_active: true },
    { id: generateId(), pattern: 'мтс|билайн|мегафон|tele2|ростелеком|мосэнерго|жкх', match_type: 'regex', category_id: categories[4].id, priority: 50, is_active: true },
    { id: generateId(), pattern: 'аптека|горздрав|ригла|инвитро|клиника', match_type: 'regex', category_id: categories[5].id, priority: 60, is_active: true },
    { id: generateId(), pattern: 'кинопоиск|яндекс\\.?плюс|spotify|steam|кино', match_type: 'regex', category_id: categories[6].id, priority: 70, is_active: true },
    { id: generateId(), pattern: 'зарплата|аванс|выплата', match_type: 'regex', category_id: categories[7].id, priority: 80, is_active: true },
    { id: generateId(), pattern: 'кэшбэк|кешбэк|процент на остаток', match_type: 'regex', category_id: categories[8].id, priority: 85, is_active: true },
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
      id: generateId(),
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
    makeTx(0, 'expense', 'own', 1450, 'Аптека Ригла', 5, -9, 17),
    makeTx(3, 'expense', 'own', 399, 'Яндекс Плюс', 6, -12, 9),
    makeTx(1, 'income', 'own', 2450, 'Кэшбэк Альфа-Банк', 8, -14, 10),
    makeTx(0, 'expense', 'own', 4200, 'ИП Смирнов А.В.', null, 0, 11, { needsReview: true, source: 'webhook', description: 'Пуш-уведомление без категории' }),
  ];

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
    installment_plans: [split1.plan, split2.plan, halvaPlan.plan],
    installment_payments: [...split1.payments, ...split2.payments, ...halvaPlan.payments],
    ingest_logs: [],
    app_security,
  };
}

function loadDb(): LocalDatabaseSchema {
  if (typeof window === 'undefined') return createSeedDatabase();
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as LocalDatabaseSchema;
    }
  } catch {
    // ignore corrupted storage and re-seed
  }
  const seed = createSeedDatabase();
  saveDb(seed);
  return seed;
}

function saveDb(db: LocalDatabaseSchema): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors
  }
}

function mutateDb<T>(fn: (db: LocalDatabaseSchema) => T): T {
  const db = loadDb();
  const res = fn(db);
  saveDb(db);
  return res;
}

export const clientStore = {
  getSnapshot(): LocalDatabaseSchema {
    return loadDb();
  },

  getAuthStatus(): {
    hasPin: boolean;
    authenticated: boolean;
    hasWebAuthn: boolean;
    themeAccent: ThemeAccent;
  } {
    const db = loadDb();
    const hasPin = Boolean(db.app_security.pin_hash);
    const unlocked =
      typeof window !== 'undefined' && sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1';
    return {
      hasPin,
      authenticated: !hasPin || unlocked,
      hasWebAuthn: db.app_security.webauthn_credentials.length > 0,
      themeAccent: db.app_security.theme_accent,
    };
  },

  setThemeAccent(accent: ThemeAccent): void {
    mutateDb((db) => {
      db.app_security.theme_accent = accent;
      db.app_security.updated_at = new Date().toISOString();
    });
  },

  setupPin(pin: string): void {
    const salt = generateId().slice(0, 12);
    const hash = sha256Hex(`${salt}:${pin}`);
    mutateDb((db) => {
      db.app_security.pin_salt = salt;
      db.app_security.pin_hash = hash;
      db.app_security.updated_at = new Date().toISOString();
    });
    if (typeof window !== 'undefined') sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
  },

  disablePin(): void {
    mutateDb((db) => {
      db.app_security.pin_salt = null;
      db.app_security.pin_hash = null;
      db.app_security.updated_at = new Date().toISOString();
    });
  },

  verifyPin(pin: string): boolean {
    const db = loadDb();
    if (!db.app_security.pin_hash || !db.app_security.pin_salt) return true;
    const ok = sha256Hex(`${db.app_security.pin_salt}:${pin}`) === db.app_security.pin_hash;
    if (ok && typeof window !== 'undefined') {
      sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
    }
    return ok;
  },

  lockApp(): void {
    if (typeof window !== 'undefined') sessionStorage.removeItem(SESSION_UNLOCK_KEY);
  },

  registerWebAuthnCredential(credentialId: string, deviceName: string): number {
    return mutateDb((db) => {
      const next = [
        ...db.app_security.webauthn_credentials.filter((c) => c.id !== credentialId),
        {
          id: credentialId,
          publicKey: 'passkey',
          counter: 0,
          deviceName,
          createdAt: new Date().toISOString(),
        },
      ];
      db.app_security.webauthn_credentials = next;
      db.app_security.updated_at = new Date().toISOString();
      return next.length;
    });
  },

  verifyWebAuthnCredential(credentialId: string): boolean {
    const db = loadDb();
    const ok = db.app_security.webauthn_credentials.some((c) => c.id === credentialId);
    if (ok && typeof window !== 'undefined') {
      sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
    }
    return ok;
  },

  getDashboardData(period: 'week' | 'month' | 'year' = 'month'): {
    kpis: DashboardKPIs;
    accounts: Account[];
    allAccounts: Account[];
    categories: Category[];
    categoryBreakdown: CategoryBreakdownItem[];
    totalPeriodSpend: number;
    monthlyTrend: MonthlyTrendPoint[];
    upcomingPayments: UpcomingPaymentItem[];
    reviewQueue: Transaction[];
    recentTransactions: Transaction[];
  } {
    const snap = loadDb();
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

    return {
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
    };
  },

  getAccountDetail(slug: string) {
    const snap = loadDb();
    const account = snap.accounts.find((a) => a.slug === slug) ?? null;
    if (!account) return null;

    const accountTransactions = snap.transactions
      .filter((t) => t.account_id === account.id || t.transfer_to_account_id === account.id)
      .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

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
    if (balanceHistory.length === 0) {
      balanceHistory.push({ date: 'Сегодня', balance: account.own_balance });
    }

    const plans = snap.installment_plans.filter((p) => p.account_id === account.id);
    const planIds = new Set(plans.map((p) => p.id));
    const payments = snap.installment_payments
      .filter((p) => planIds.has(p.plan_id))
      .sort((a, b) => a.due_date.localeCompare(b.due_date));

    return {
      account,
      allAccounts: snap.accounts.filter((a) => !a.is_archived).sort((a, b) => a.sort_order - b.sort_order),
      categories: snap.categories,
      transactions: accountTransactions,
      balanceHistory,
      plans,
      payments,
    };
  },

  createAccount(input: {
    bankCode: BankCode;
    name: string;
    last4?: string;
    ownBalance?: number;
    creditLimitTotal?: number;
  }): Account {
    return mutateDb((db) => {
      const id = generateId();
      const slug = `${input.bankCode}-${id.slice(0, 6)}`;
      const accountType: AccountType =
        input.bankCode === 'halva'
          ? 'hybrid'
          : input.bankCode === 'yandex_split'
            ? 'bnpl'
            : 'debit';
      const maxSort = db.accounts.reduce((m, a) => Math.max(m, a.sort_order), 0);
      const acc: Account = {
        id,
        slug,
        name: input.name.trim(),
        bank_code: input.bankCode,
        account_type: accountType,
        last4: (input.last4 ?? '').replace(/\D/g, '').slice(-4),
        currency: 'RUB',
        own_balance: roundMoney(Math.max(0, Number(input.ownBalance ?? 0))),
        credit_limit_total:
          accountType === 'hybrid'
            ? roundMoney(Math.max(0, Number(input.creditLimitTotal ?? 150000)))
            : 0,
        credit_limit_used: 0,
        color_hex: BANK_COLORS[input.bankCode],
        sort_order: maxSort + 1,
        is_archived: false,
        updated_at: new Date().toISOString(),
      };
      db.accounts.push(acc);
      return acc;
    });
  },

  updateAccount(slug: string, patch: { isArchived?: boolean; name?: string; last4?: string }): void {
    mutateDb((db) => {
      const acc = db.accounts.find((a) => a.slug === slug);
      if (!acc) return;
      if (patch.isArchived !== undefined) acc.is_archived = patch.isArchived;
      if (patch.name !== undefined && patch.name.trim()) acc.name = patch.name.trim();
      if (patch.last4 !== undefined) acc.last4 = patch.last4.replace(/\D/g, '').slice(-4);
      acc.updated_at = new Date().toISOString();
    });
  },

  getTransactions(filters: {
    account?: string;
    categoryId?: string;
    fundsSource?: string;
    period?: string;
    search?: string;
  }) {
    const snap = loadDb();
    const accountById = new Map(snap.accounts.map((a) => [a.id, a]));
    const catById = new Map(snap.categories.map((c) => [c.id, c]));

    let cutoffMs = 0;
    if (filters.period === 'week') cutoffMs = Date.now() - 7 * 86400_000;
    else if (filters.period === 'month') cutoffMs = Date.now() - 30 * 86400_000;
    else if (filters.period === 'year') cutoffMs = Date.now() - 365 * 86400_000;

    const search = (filters.search ?? '').trim().toLowerCase();

    const filtered = snap.transactions
      .filter((tx) => {
        if (filters.account && filters.account !== 'all') {
          const acc = accountById.get(tx.account_id);
          const target = tx.transfer_to_account_id
            ? accountById.get(tx.transfer_to_account_id)
            : null;
          if (acc?.slug !== filters.account && target?.slug !== filters.account) return false;
        }
        if (filters.categoryId && filters.categoryId !== 'all' && tx.category_id !== filters.categoryId) {
          return false;
        }
        if (filters.fundsSource && filters.fundsSource !== 'all' && tx.funds_source !== filters.fundsSource) {
          return false;
        }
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

    return {
      transactions: filtered,
      accounts: snap.accounts.filter((a) => !a.is_archived).sort((a, b) => a.sort_order - b.sort_order),
      allAccounts: snap.accounts,
      categories: snap.categories,
    };
  },

  createTransaction(input: {
    accountId: string;
    transferToAccountId?: string | null;
    txType: TxType;
    fundsSource: FundsSource;
    amount: number;
    balanceAfter?: number | null;
    merchant: string;
    description?: string;
    categoryId?: string | null;
    occurredAt?: string;
    source?: TxSource;
    dedupHash?: string | null;
    needsReview?: boolean;
    installmentMonths?: number;
    firstPaymentPaidNow?: boolean;
  }): Transaction {
    return mutateDb((db) => {
      if (input.dedupHash && db.transactions.some((t) => t.dedup_hash === input.dedupHash)) {
        throw new Error('DUPLICATE_TRANSACTION');
      }
      const acc = db.accounts.find((a) => a.id === input.accountId);
      if (!acc) throw new Error('Счёт не найден');

      const nowIso = new Date().toISOString();
      const occurredAt = input.occurredAt ?? nowIso;
      const transferCatId =
        input.txType === 'transfer' && !input.categoryId
          ? db.categories.find((c) => c.slug === 'transfer')?.id ?? null
          : input.categoryId ?? null;

      const tx: Transaction = {
        id: generateId(),
        account_id: acc.id,
        transfer_to_account_id: input.transferToAccountId ?? null,
        tx_type: input.txType,
        funds_source: acc.bank_code === 'yandex_split' ? 'credit' : input.fundsSource,
        amount: roundMoney(input.amount),
        balance_after: input.balanceAfter ?? null,
        merchant: input.merchant.trim() || 'Операция',
        description: input.description?.trim() ?? '',
        category_id: transferCatId,
        occurred_at: occurredAt,
        source: input.source ?? 'manual',
        dedup_hash:
          input.dedupHash ??
          computeDedupHash({
            bankCode: acc.bank_code,
            occurredAt,
            amount: input.amount,
            txType: input.txType,
            merchant: input.merchant,
          }),
        needs_review: Boolean(input.needsReview),
        raw_payload: null,
        created_at: nowIso,
      };

      db.transactions.unshift(tx);
      db.accounts = applyTransactionToAccounts(db.accounts, {
        accountId: tx.account_id,
        transferToAccountId: tx.transfer_to_account_id,
        txType: tx.tx_type,
        fundsSource: tx.funds_source,
        amount: tx.amount,
        balanceAfter: tx.balance_after,
      });

      if (
        input.installmentMonths &&
        input.installmentMonths >= 2 &&
        (acc.bank_code === 'yandex_split' || (acc.bank_code === 'halva' && tx.funds_source === 'credit'))
      ) {
        const schedule = buildInstallmentSchedule({
          accountId: acc.id,
          bankCode: acc.bank_code,
          title: tx.merchant,
          totalAmount: tx.amount,
          monthsCount: input.installmentMonths,
          startDate: occurredAt.slice(0, 10),
          sourceTransactionId: tx.id,
          firstPaymentPaidNow: input.firstPaymentPaidNow ?? acc.bank_code === 'yandex_split',
        });
        db.installment_plans.unshift(schedule.plan);
        db.installment_payments.push(...schedule.payments);
      }

      return tx;
    });
  },

  updateTransactionCategory(id: string, categoryId: string | null): void {
    mutateDb((db) => {
      const tx = db.transactions.find((t) => t.id === id);
      if (tx) {
        tx.category_id = categoryId;
        tx.needs_review = false;
      }
    });
  },

  deleteTransaction(id: string): void {
    mutateDb((db) => {
      db.transactions = db.transactions.filter((t) => t.id !== id);
    });
  },

  markInstallmentPaymentPaid(paymentId: string, paidFromAccountId?: string): void {
    mutateDb((db) => {
      const payment = db.installment_payments.find((p) => p.id === paymentId);
      if (!payment || payment.status === 'paid') return;
      const nowIso = new Date().toISOString();

      const plan = db.installment_plans.find((pl) => pl.id === payment.plan_id);
      const planAccount = plan ? db.accounts.find((a) => a.id === plan.account_id) : null;
      const sourceDebitAccount = paidFromAccountId
        ? db.accounts.find((a) => a.id === paidFromAccountId)
        : db.accounts.find((a) => !a.is_archived && a.bank_code === 'sber');

      let paymentTxId: string | null = null;
      if (sourceDebitAccount) {
        const tx: Transaction = {
          id: generateId(),
          account_id: sourceDebitAccount.id,
          transfer_to_account_id: null,
          tx_type: 'installment_payment',
          funds_source: 'own',
          amount: payment.amount,
          balance_after: null,
          merchant: `Платёж #${payment.payment_number}: ${plan?.title ?? 'Рассрочка'}`,
          description: planAccount?.name ?? '',
          category_id: db.categories.find((c) => c.slug === 'bills')?.id ?? null,
          occurred_at: nowIso,
          source: 'manual',
          dedup_hash: null,
          needs_review: false,
          raw_payload: null,
          created_at: nowIso,
        };
        db.transactions.unshift(tx);
        paymentTxId = tx.id;
        sourceDebitAccount.own_balance = roundMoney(sourceDebitAccount.own_balance - payment.amount);
        sourceDebitAccount.updated_at = nowIso;
      }

      if (planAccount && planAccount.bank_code === 'halva') {
        planAccount.credit_limit_used = roundMoney(
          Math.max(0, planAccount.credit_limit_used - payment.amount)
        );
        planAccount.updated_at = nowIso;
      }

      payment.status = 'paid';
      payment.paid_at = nowIso;
      payment.paid_from_account_id = sourceDebitAccount?.id ?? null;
      payment.payment_transaction_id = paymentTxId;

      if (plan) {
        const siblings = db.installment_payments.filter((p) => p.plan_id === plan.id);
        if (siblings.every((p) => p.status === 'paid')) {
          plan.status = 'completed';
        }
      }
    });
  },

  async previewStatementFile(file: File, bankOverride?: BankCode) {
    const snap = loadDb();
    const existingDedupHashes = new Set(
      snap.transactions.map((t) => t.dedup_hash).filter((h): h is string => Boolean(h))
    );
    const buffer = await file.arrayBuffer();
    return parseStatementFile({
      fileName: file.name,
      buffer,
      bankOverride,
      accounts: snap.accounts,
      categories: snap.categories,
      rules: snap.categorization_rules,
      existingDedupHashes,
    });
  },

  commitStatementRows(fileName: string, rows: ParsedStatementRow[]) {
    const ext = fileName.toLowerCase().split('.').pop();
    const source: TxSource = ext === 'xlsx' || ext === 'xls' ? 'import_xlsx' : 'import_csv';
    let imported = 0;
    let skippedDuplicates = 0;

    const ordered = [...rows].sort(
      (a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
    );

    for (const row of ordered) {
      if (row.isDuplicate) {
        skippedDuplicates++;
        continue;
      }
      try {
        this.createTransaction({
          accountId: row.accountId,
          txType: row.txType,
          fundsSource: row.fundsSource,
          amount: row.amount,
          balanceAfter: row.balanceAfter,
          merchant: row.merchant,
          description: row.description,
          categoryId: row.categoryId,
          occurredAt: row.occurredAt,
          source,
          dedupHash: row.dedupHash,
          needsReview: !row.categoryId && !row.isTransfer,
        });
        imported++;
      } catch (err) {
        if (err instanceof Error && err.message === 'DUPLICATE_TRANSACTION') {
          skippedDuplicates++;
        }
      }
    }

    return { imported, skippedDuplicates };
  },

  ingestNotificationText(rawText: string, sourceChannel = 'manual_paste'): {
    ok: boolean;
    status: 'parsed' | 'duplicate' | 'failed';
    account?: string;
    message?: string;
  } {
    const snap = loadDb();
    const parsed = parseNotificationText(rawText);
    if (!parsed) {
      mutateDb((db) => {
        db.ingest_logs.unshift({
          id: generateId(),
          raw_text: rawText,
          source_channel: sourceChannel,
          status: 'failed',
          transaction_id: null,
          error_message: 'Не удалось распознать сумму или банк',
          created_at: new Date().toISOString(),
        });
      });
      return { ok: false, status: 'failed', message: 'Не удалось распознать формат уведомления' };
    }

    const activeAccounts = snap.accounts.filter((a) => !a.is_archived);
    const account =
      (parsed.last4 ? activeAccounts.find((a) => a.last4 === parsed.last4) : null) ??
      activeAccounts.find((a) => a.bank_code === parsed.bankCode) ??
      snap.accounts[0];

    const isTransfer = detectIsInternalTransfer(rawText, parsed.txType);
    const txType = isTransfer ? 'transfer' : parsed.txType;
    const transferCat = snap.categories.find((c) => c.slug === 'transfer') ?? null;
    const matchedCat = isTransfer
      ? transferCat
      : categorizeMerchant(parsed.merchant, snap.categorization_rules, snap.categories);

    const dedupHash = computeDedupHash({
      bankCode: account.bank_code,
      occurredAt: parsed.occurredAt,
      amount: parsed.amount,
      txType,
      merchant: parsed.merchant,
    });

    try {
      const tx = this.createTransaction({
        accountId: account.id,
        txType,
        fundsSource: parsed.fundsSource,
        amount: parsed.amount,
        balanceAfter: parsed.balanceAfter,
        merchant: parsed.merchant,
        description: `Авто-разбор (${sourceChannel})`,
        categoryId: matchedCat?.id ?? null,
        occurredAt: parsed.occurredAt,
        source: 'webhook',
        dedupHash,
        needsReview: !matchedCat,
      });

      mutateDb((db) => {
        db.ingest_logs.unshift({
          id: generateId(),
          raw_text: rawText,
          source_channel: sourceChannel,
          status: 'parsed',
          transaction_id: tx.id,
          error_message: null,
          created_at: new Date().toISOString(),
        });
      });

      return { ok: true, status: 'parsed', account: account.name };
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_TRANSACTION') {
        return { ok: true, status: 'duplicate', account: account.name };
      }
      return {
        ok: false,
        status: 'failed',
        message: err instanceof Error ? err.message : 'Ошибка сохранения',
      };
    }
  },

  exportCsvContent(): string {
    const snap = loadDb();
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
      'Источник',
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

    return '\uFEFF' + [header, ...lines].join('\r\n');
  },

  exportJsonContent(): string {
    const snap = loadDb();
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'МоиРасходы PWA',
        ...snap,
      },
      null,
      2
    );
  },

  importJsonBackup(jsonText: string): { ok: boolean; error?: string } {
    try {
      const parsed = JSON.parse(jsonText) as Partial<LocalDatabaseSchema>;
      if (!Array.isArray(parsed.accounts) || !Array.isArray(parsed.transactions)) {
        return { ok: false, error: 'Некорректный формат JSON-бэкапа' };
      }
      const current = loadDb();
      const restored: LocalDatabaseSchema = {
        accounts: parsed.accounts,
        categories: parsed.categories ?? current.categories,
        categorization_rules: parsed.categorization_rules ?? current.categorization_rules,
        transactions: parsed.transactions,
        installment_plans: parsed.installment_plans ?? [],
        installment_payments: parsed.installment_payments ?? [],
        ingest_logs: parsed.ingest_logs ?? [],
        app_security: parsed.app_security ?? current.app_security,
      };
      saveDb(restored);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Ошибка чтения JSON-файла' };
    }
  },

  resetToCleanStart(): void {
    const seed = createSeedDatabase();
    for (const acc of seed.accounts) {
      acc.own_balance = 0;
      acc.credit_limit_used = 0;
    }
    seed.transactions = [];
    seed.installment_plans = [];
    seed.installment_payments = [];
    seed.ingest_logs = [];
    saveDb(seed);
  },
};
