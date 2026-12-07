import { randomUUID } from 'node:crypto';
import type {
  Account,
  AccountType,
  AppSecurity,
  BankCode,
  CategorizationRule,
  Category,
  FundsSource,
  IngestLog,
  InstallmentPayment,
  InstallmentPlan,
  LocalDatabaseSchema,
  ThemeAccent,
  Transaction,
  TxSource,
  TxType,
  WebAuthnCredentialRecord,
} from '@/types/finance';
import { applyTransactionToAccounts, roundMoney } from '@/lib/finance/balances';
import { buildInstallmentSchedule } from '@/lib/finance/installments';
import { mutateLocalDb, readLocalDb } from './local-store';
import { getNetlifyDb, isNetlifyDbConfigured, toDateOnly, toIsoString } from './netlify-adapter';
import { getPostgresDb, isPostgresConfigured } from './postgres-adapter';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase-adapter';

export interface CreateTransactionInput {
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
  rawPayload?: Record<string, unknown> | null;
  installmentMonths?: number;
  firstPaymentPaidNow?: boolean;
}

export interface CreateAccountInput {
  bankCode: BankCode;
  name: string;
  last4?: string;
  ownBalance?: number;
  creditLimitTotal?: number;
}

const BANK_COLORS: Record<BankCode, string> = {
  sber: '#10B981',
  alfa: '#EF4444',
  halva: '#F97316',
  yandex_pay: '#FACC15',
  yandex_split: '#8B5CF6',
};

function mapAccountRow(row: Record<string, unknown>): Account {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    bank_code: row.bank_code as BankCode,
    account_type: row.account_type as AccountType,
    last4: String(row.last4 ?? ''),
    currency: 'RUB',
    own_balance: Number(row.own_balance ?? 0),
    credit_limit_total: Number(row.credit_limit_total ?? 0),
    credit_limit_used: Number(row.credit_limit_used ?? 0),
    color_hex: String(row.color_hex ?? '#10B981'),
    sort_order: Number(row.sort_order ?? 0),
    is_archived: Boolean(row.is_archived ?? false),
    updated_at: toIsoString(row.updated_at),
  };
}

function isSqlBackendConfigured(): boolean {
  return isPostgresConfigured() || isNetlifyDbConfigured();
}

function getSqlBackend() {
  return isPostgresConfigured() ? getPostgresDb() : getNetlifyDb();
}

class FinanceRepository {
  get storageMode(): 'postgres' | 'netlify' | 'supabase' | 'local' {
    if (isPostgresConfigured()) return 'postgres';
    if (isNetlifyDbConfigured()) return 'netlify';
    if (isSupabaseConfigured()) return 'supabase';
    return 'local';
  }

  async getSnapshot(): Promise<LocalDatabaseSchema> {
    if (isSqlBackendConfigured()) {
      const db = getSqlBackend();
      const [
        accountsRows,
        categoriesRows,
        rulesRows,
        txRows,
        plansRows,
        paymentsRows,
        logsRows,
        secRows,
      ] = await Promise.all([
        db.sql`SELECT * FROM accounts ORDER BY sort_order ASC, updated_at ASC`,
        db.sql`SELECT * FROM categories`,
        db.sql`SELECT * FROM categorization_rules ORDER BY priority ASC`,
        db.sql`SELECT * FROM transactions ORDER BY occurred_at DESC LIMIT 1000`,
        db.sql`SELECT * FROM installment_plans ORDER BY created_at DESC`,
        db.sql`SELECT * FROM installment_payments ORDER BY due_date ASC`,
        db.sql`SELECT * FROM ingest_logs ORDER BY created_at DESC LIMIT 100`,
        db.sql`SELECT * FROM app_security WHERE id = 1`,
      ]);

      const secRow = secRows[0] as Record<string, unknown> | undefined;
      return {
        accounts: (accountsRows as Record<string, unknown>[]).map(mapAccountRow),
        categories: (categoriesRows as Record<string, unknown>[]).map((c) => ({
          id: String(c.id),
          slug: String(c.slug),
          name: String(c.name),
          icon: String(c.icon),
          color_hex: String(c.color_hex),
          kind: c.kind as Category['kind'],
          monthly_budget: c.monthly_budget !== null ? Number(c.monthly_budget) : null,
        })),
        categorization_rules: (rulesRows as Record<string, unknown>[]).map((r) => ({
          id: String(r.id),
          pattern: String(r.pattern),
          match_type: r.match_type as CategorizationRule['match_type'],
          category_id: String(r.category_id),
          priority: Number(r.priority),
          is_active: Boolean(r.is_active),
        })),
        transactions: (txRows as Record<string, unknown>[]).map((t) => ({
          id: String(t.id),
          account_id: String(t.account_id),
          transfer_to_account_id: t.transfer_to_account_id ? String(t.transfer_to_account_id) : null,
          tx_type: t.tx_type as TxType,
          funds_source: t.funds_source as FundsSource,
          amount: Number(t.amount),
          balance_after: t.balance_after !== null ? Number(t.balance_after) : null,
          merchant: String(t.merchant ?? ''),
          description: String(t.description ?? ''),
          category_id: t.category_id ? String(t.category_id) : null,
          occurred_at: toIsoString(t.occurred_at),
          source: t.source as TxSource,
          dedup_hash: t.dedup_hash ? String(t.dedup_hash) : null,
          needs_review: Boolean(t.needs_review),
          raw_payload: (t.raw_payload as Record<string, unknown> | null) ?? null,
          created_at: toIsoString(t.created_at),
        })),
        installment_plans: (plansRows as Record<string, unknown>[]).map((p) => ({
          id: String(p.id),
          account_id: String(p.account_id),
          title: String(p.title),
          total_amount: Number(p.total_amount),
          months_count: Number(p.months_count),
          payment_frequency: p.payment_frequency as InstallmentPlan['payment_frequency'],
          start_date: toDateOnly(p.start_date),
          status: p.status as InstallmentPlan['status'],
          source_transaction_id: p.source_transaction_id ? String(p.source_transaction_id) : null,
          created_at: toIsoString(p.created_at),
        })),
        installment_payments: (paymentsRows as Record<string, unknown>[]).map((p) => ({
          id: String(p.id),
          plan_id: String(p.plan_id),
          payment_number: Number(p.payment_number),
          due_date: toDateOnly(p.due_date),
          amount: Number(p.amount),
          status: p.status as InstallmentPayment['status'],
          paid_at: p.paid_at ? toIsoString(p.paid_at) : null,
          paid_from_account_id: p.paid_from_account_id ? String(p.paid_from_account_id) : null,
          payment_transaction_id: p.payment_transaction_id ? String(p.payment_transaction_id) : null,
        })),
        ingest_logs: (logsRows as Record<string, unknown>[]).map((l) => ({
          id: String(l.id),
          raw_text: String(l.raw_text),
          source_channel: String(l.source_channel),
          status: l.status as IngestLog['status'],
          transaction_id: l.transaction_id ? String(l.transaction_id) : null,
          error_message: l.error_message ? String(l.error_message) : null,
          created_at: toIsoString(l.created_at),
        })),
        app_security: secRow
          ? {
              id: 1,
              pin_hash: secRow.pin_hash ? String(secRow.pin_hash) : null,
              pin_salt: secRow.pin_salt ? String(secRow.pin_salt) : null,
              webauthn_credentials:
                (secRow.webauthn_credentials as WebAuthnCredentialRecord[]) ?? [],
              theme_accent: (secRow.theme_accent as ThemeAccent) ?? 'emerald',
              updated_at: toIsoString(secRow.updated_at),
            }
          : {
              id: 1,
              pin_hash: null,
              pin_salt: null,
              webauthn_credentials: [],
              theme_accent: 'emerald',
              updated_at: new Date().toISOString(),
            },
      };
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      return readLocalDb();
    }

    const [accountsRes, categoriesRes, rulesRes, txRes, plansRes, paymentsRes, logsRes, secRes] =
      await Promise.all([
        sb.from('accounts').select('*').order('sort_order', { ascending: true }),
        sb.from('categories').select('*'),
        sb.from('categorization_rules').select('*').order('priority', { ascending: true }),
        sb.from('transactions').select('*').order('occurred_at', { ascending: false }).limit(1000),
        sb.from('installment_plans').select('*').order('created_at', { ascending: false }),
        sb.from('installment_payments').select('*').order('due_date', { ascending: true }),
        sb.from('ingest_logs').select('*').order('created_at', { ascending: false }).limit(100),
        sb.from('app_security').select('*').eq('id', 1).maybeSingle(),
      ]);

    const accounts = ((accountsRes.data ?? []) as Account[]).map((a) => ({
      ...a,
      own_balance: Number(a.own_balance),
      credit_limit_total: Number(a.credit_limit_total),
      credit_limit_used: Number(a.credit_limit_used),
      is_archived: Boolean(a.is_archived ?? false),
    }));

    const transactions = ((txRes.data ?? []) as Transaction[]).map((t) => ({
      ...t,
      amount: Number(t.amount),
      balance_after: t.balance_after !== null ? Number(t.balance_after) : null,
    }));

    const installment_plans = ((plansRes.data ?? []) as InstallmentPlan[]).map((p) => ({
      ...p,
      total_amount: Number(p.total_amount),
    }));

    const installment_payments = ((paymentsRes.data ?? []) as InstallmentPayment[]).map((p) => ({
      ...p,
      amount: Number(p.amount),
    }));

    return {
      accounts,
      categories: (categoriesRes.data ?? []) as Category[],
      categorization_rules: (rulesRes.data ?? []) as CategorizationRule[],
      transactions,
      installment_plans,
      installment_payments,
      ingest_logs: (logsRes.data ?? []) as IngestLog[],
      app_security: (secRes.data as AppSecurity | null) ?? {
        id: 1,
        pin_hash: null,
        pin_salt: null,
        webauthn_credentials: [],
        theme_accent: 'emerald',
        updated_at: new Date().toISOString(),
      },
    };
  }

  async getAccountBySlug(slug: string): Promise<Account | null> {
    const snap = await this.getSnapshot();
    return snap.accounts.find((a) => a.slug === slug) ?? null;
  }

  async createAccount(input: CreateAccountInput): Promise<Account> {
    const nowIso = new Date().toISOString();
    const id = randomUUID();
    const slug = `${input.bankCode}-${id.slice(0, 6)}`;
    const accountType: AccountType =
      input.bankCode === 'halva'
        ? 'hybrid'
        : input.bankCode === 'yandex_split'
          ? 'bnpl'
          : 'debit';
    const last4 = (input.last4 ?? '').replace(/\D/g, '').slice(-4);
    const ownBalance = roundMoney(Math.max(0, Number(input.ownBalance ?? 0)));
    const creditLimitTotal =
      accountType === 'hybrid' ? roundMoney(Math.max(0, Number(input.creditLimitTotal ?? 150000))) : 0;

    if (isSqlBackendConfigured()) {
      const db = getSqlBackend();
      const countRes = await db.sql`SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM accounts`;
      const sortOrder = Number((countRes[0] as { max_sort?: number })?.max_sort ?? 0) + 1;
      const rows = await db.sql`
        INSERT INTO accounts (
          id, slug, name, bank_code, account_type, last4, currency,
          own_balance, credit_limit_total, credit_limit_used, color_hex, sort_order, is_archived, updated_at
        )
        VALUES (
          ${id}, ${slug}, ${input.name.trim()}, ${input.bankCode}, ${accountType}, ${last4}, 'RUB',
          ${ownBalance}, ${creditLimitTotal}, ${0}, ${BANK_COLORS[input.bankCode]}, ${sortOrder}, ${false}, ${nowIso}
        )
        RETURNING *
      `;
      return mapAccountRow(rows[0] as Record<string, unknown>);
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      return mutateLocalDb((db) => {
        const maxSort = db.accounts.reduce((m, a) => Math.max(m, a.sort_order), 0);
        const acc: Account = {
          id,
          slug,
          name: input.name.trim(),
          bank_code: input.bankCode,
          account_type: accountType,
          last4,
          currency: 'RUB',
          own_balance: ownBalance,
          credit_limit_total: creditLimitTotal,
          credit_limit_used: 0,
          color_hex: BANK_COLORS[input.bankCode],
          sort_order: maxSort + 1,
          is_archived: false,
          updated_at: nowIso,
        };
        db.accounts.push(acc);
        return acc;
      });
    }

    const { data: existing } = await sb.from('accounts').select('sort_order');
    const maxSort = ((existing ?? []) as { sort_order: number }[]).reduce(
      (m, a) => Math.max(m, a.sort_order),
      0
    );
    const { data, error } = await sb
      .from('accounts')
      .insert({
        id,
        slug,
        name: input.name.trim(),
        bank_code: input.bankCode,
        account_type: accountType,
        last4,
        currency: 'RUB',
        own_balance: ownBalance,
        credit_limit_total: creditLimitTotal,
        credit_limit_used: 0,
        color_hex: BANK_COLORS[input.bankCode],
        sort_order: maxSort + 1,
        is_archived: false,
        updated_at: nowIso,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'CREATE_ACCOUNT_FAILED');
    return mapAccountRow(data as Record<string, unknown>);
  }

  async updateAccount(
    slug: string,
    patch: { isArchived?: boolean; name?: string; last4?: string }
  ): Promise<Account | null> {
    const nowIso = new Date().toISOString();

    if (isSqlBackendConfigured()) {
      const db = getSqlBackend();
      const existing = await db.sql`SELECT * FROM accounts WHERE slug = ${slug}`;
      const row = existing[0] as Record<string, unknown> | undefined;
      if (!row) return null;

      const nextArchived = patch.isArchived ?? Boolean(row.is_archived);
      const nextName = patch.name !== undefined ? patch.name.trim() : String(row.name);
      const nextLast4 =
        patch.last4 !== undefined
          ? patch.last4.replace(/\D/g, '').slice(-4)
          : String(row.last4 ?? '');

      const updated = await db.sql`
        UPDATE accounts
        SET is_archived = ${nextArchived}, name = ${nextName}, last4 = ${nextLast4}, updated_at = ${nowIso}
        WHERE slug = ${slug}
        RETURNING *
      `;
      return updated[0] ? mapAccountRow(updated[0] as Record<string, unknown>) : null;
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      return mutateLocalDb((db) => {
        const acc = db.accounts.find((a) => a.slug === slug);
        if (!acc) return null;
        if (patch.isArchived !== undefined) acc.is_archived = patch.isArchived;
        if (patch.name !== undefined && patch.name.trim()) acc.name = patch.name.trim();
        if (patch.last4 !== undefined) acc.last4 = patch.last4.replace(/\D/g, '').slice(-4);
        acc.updated_at = nowIso;
        return acc;
      });
    }

    const updateBody: Record<string, unknown> = { updated_at: nowIso };
    if (patch.isArchived !== undefined) updateBody.is_archived = patch.isArchived;
    if (patch.name !== undefined && patch.name.trim()) updateBody.name = patch.name.trim();
    if (patch.last4 !== undefined) updateBody.last4 = patch.last4.replace(/\D/g, '').slice(-4);

    const { data } = await sb.from('accounts').update(updateBody).eq('slug', slug).select('*').maybeSingle();
    return data ? mapAccountRow(data as Record<string, unknown>) : null;
  }

  async createTransaction(input: CreateTransactionInput): Promise<{
    transaction: Transaction;
    plan?: InstallmentPlan;
    payments?: InstallmentPayment[];
  }> {
    const nowIso = new Date().toISOString();
    const occurredAt = input.occurredAt ?? nowIso;

    if (isSqlBackendConfigured()) {
      const db = getSqlBackend();
      if (input.dedupHash) {
        const dup = await db.sql`SELECT id FROM transactions WHERE dedup_hash = ${input.dedupHash} LIMIT 1`;
        if (dup.length > 0) throw new Error('DUPLICATE_TRANSACTION');
      }

      const accRows = await db.sql`SELECT * FROM accounts`;
      const accounts = (accRows as Record<string, unknown>[]).map(mapAccountRow);
      const acc = accounts.find((a) => a.id === input.accountId);
      if (!acc) throw new Error('ACCOUNT_NOT_FOUND');

      const txId = randomUUID();
      const amount = roundMoney(input.amount);
      const merchant = input.merchant.trim() || 'Операция';
      const description = input.description?.trim() ?? '';
      const source = input.source ?? 'manual';
      const needsReview = Boolean(input.needsReview);
      const rawJson = input.rawPayload ? JSON.stringify(input.rawPayload) : null;

      await db.sql`
        INSERT INTO transactions (
          id, account_id, transfer_to_account_id, tx_type, funds_source, amount,
          balance_after, merchant, description, category_id, occurred_at, source,
          dedup_hash, needs_review, raw_payload, created_at
        )
        VALUES (
          ${txId}, ${input.accountId}, ${input.transferToAccountId ?? null}, ${input.txType}, ${input.fundsSource},
          ${amount}, ${input.balanceAfter ?? null}, ${merchant}, ${description}, ${input.categoryId ?? null},
          ${occurredAt}, ${source}, ${input.dedupHash ?? null}, ${needsReview}, ${rawJson}::jsonb, ${nowIso}
        )
      `;

      const updatedAccounts = applyTransactionToAccounts(accounts, {
        accountId: input.accountId,
        transferToAccountId: input.transferToAccountId,
        txType: input.txType,
        fundsSource: input.fundsSource,
        amount,
        balanceAfter: input.balanceAfter,
      });

      for (const ua of updatedAccounts) {
        const orig = accounts.find((a) => a.id === ua.id);
        if (orig && (orig.own_balance !== ua.own_balance || orig.credit_limit_used !== ua.credit_limit_used)) {
          await db.sql`
            UPDATE accounts
            SET own_balance = ${ua.own_balance}, credit_limit_used = ${ua.credit_limit_used}, updated_at = ${nowIso}
            WHERE id = ${ua.id}
          `;
        }
      }

      const tx: Transaction = {
        id: txId,
        account_id: input.accountId,
        transfer_to_account_id: input.transferToAccountId ?? null,
        tx_type: input.txType,
        funds_source: input.fundsSource,
        amount,
        balance_after: input.balanceAfter ?? null,
        merchant,
        description,
        category_id: input.categoryId ?? null,
        occurred_at: occurredAt,
        source,
        dedup_hash: input.dedupHash ?? null,
        needs_review: needsReview,
        raw_payload: input.rawPayload ?? null,
        created_at: nowIso,
      };

      let createdPlan: InstallmentPlan | undefined;
      let createdPayments: InstallmentPayment[] | undefined;

      if (
        input.installmentMonths &&
        input.installmentMonths >= 2 &&
        (acc.bank_code === 'yandex_split' || (acc.bank_code === 'halva' && input.fundsSource === 'credit'))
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

        await db.sql`
          INSERT INTO installment_plans (
            id, account_id, title, total_amount, months_count, payment_frequency, start_date, status, source_transaction_id, created_at
          )
          VALUES (
            ${schedule.plan.id}, ${schedule.plan.account_id}, ${schedule.plan.title}, ${schedule.plan.total_amount},
            ${schedule.plan.months_count}, ${schedule.plan.payment_frequency}, ${schedule.plan.start_date},
            ${schedule.plan.status}, ${schedule.plan.source_transaction_id}, ${schedule.plan.created_at}
          )
        `;

        for (const p of schedule.payments) {
          await db.sql`
            INSERT INTO installment_payments (
              id, plan_id, payment_number, due_date, amount, status, paid_at, paid_from_account_id, payment_transaction_id
            )
            VALUES (
              ${p.id}, ${p.plan_id}, ${p.payment_number}, ${p.due_date}, ${p.amount},
              ${p.status}, ${p.paid_at}, ${p.paid_from_account_id}, ${p.payment_transaction_id}
            )
          `;
        }
        createdPlan = schedule.plan;
        createdPayments = schedule.payments;
      }

      return { transaction: tx, plan: createdPlan, payments: createdPayments };
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      return mutateLocalDb((db) => {
        if (input.dedupHash && db.transactions.some((t) => t.dedup_hash === input.dedupHash)) {
          throw new Error('DUPLICATE_TRANSACTION');
        }

        const acc = db.accounts.find((a) => a.id === input.accountId);
        if (!acc) throw new Error('ACCOUNT_NOT_FOUND');

        const tx: Transaction = {
          id: randomUUID(),
          account_id: input.accountId,
          transfer_to_account_id: input.transferToAccountId ?? null,
          tx_type: input.txType,
          funds_source: input.fundsSource,
          amount: roundMoney(input.amount),
          balance_after: input.balanceAfter ?? null,
          merchant: input.merchant.trim() || 'Операция',
          description: input.description?.trim() ?? '',
          category_id: input.categoryId ?? null,
          occurred_at: occurredAt,
          source: input.source ?? 'manual',
          dedup_hash: input.dedupHash ?? null,
          needs_review: Boolean(input.needsReview),
          raw_payload: input.rawPayload ?? null,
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

        let createdPlan: InstallmentPlan | undefined;
        let createdPayments: InstallmentPayment[] | undefined;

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
          createdPlan = schedule.plan;
          createdPayments = schedule.payments;
        }

        return { transaction: tx, plan: createdPlan, payments: createdPayments };
      });
    }

    // Supabase mode
    if (input.dedupHash) {
      const existing = await sb
        .from('transactions')
        .select('id')
        .eq('dedup_hash', input.dedupHash)
        .maybeSingle();
      if (existing.data) throw new Error('DUPLICATE_TRANSACTION');
    }

    const { data: accountsRaw } = await sb.from('accounts').select('*');
    const accounts = (accountsRaw ?? []) as Account[];
    const acc = accounts.find((a) => a.id === input.accountId);
    if (!acc) throw new Error('ACCOUNT_NOT_FOUND');

    const { data: txData, error: txError } = await sb
      .from('transactions')
      .insert({
        account_id: input.accountId,
        transfer_to_account_id: input.transferToAccountId ?? null,
        tx_type: input.txType,
        funds_source: input.fundsSource,
        amount: roundMoney(input.amount),
        balance_after: input.balanceAfter ?? null,
        merchant: input.merchant.trim() || 'Операция',
        description: input.description?.trim() ?? '',
        category_id: input.categoryId ?? null,
        occurred_at: occurredAt,
        source: input.source ?? 'manual',
        dedup_hash: input.dedupHash ?? null,
        needs_review: Boolean(input.needsReview),
        raw_payload: input.rawPayload ?? null,
      })
      .select('*')
      .single();

    if (txError || !txData) throw new Error(txError?.message ?? 'INSERT_FAILED');

    const updatedAccounts = applyTransactionToAccounts(accounts, {
      accountId: input.accountId,
      transferToAccountId: input.transferToAccountId,
      txType: input.txType,
      fundsSource: input.fundsSource,
      amount: input.amount,
      balanceAfter: input.balanceAfter,
    });

    for (const ua of updatedAccounts) {
      const orig = accounts.find((a) => a.id === ua.id);
      if (
        orig &&
        (Number(orig.own_balance) !== ua.own_balance ||
          Number(orig.credit_limit_used) !== ua.credit_limit_used)
      ) {
        await sb
          .from('accounts')
          .update({
            own_balance: ua.own_balance,
            credit_limit_used: ua.credit_limit_used,
            updated_at: nowIso,
          })
          .eq('id', ua.id);
      }
    }

    let createdPlan: InstallmentPlan | undefined;
    let createdPayments: InstallmentPayment[] | undefined;

    if (
      input.installmentMonths &&
      input.installmentMonths >= 2 &&
      (acc.bank_code === 'yandex_split' || (acc.bank_code === 'halva' && input.fundsSource === 'credit'))
    ) {
      const schedule = buildInstallmentSchedule({
        accountId: acc.id,
        bankCode: acc.bank_code,
        title: input.merchant,
        totalAmount: input.amount,
        monthsCount: input.installmentMonths,
        startDate: occurredAt.slice(0, 10),
        sourceTransactionId: txData.id,
        firstPaymentPaidNow: input.firstPaymentPaidNow ?? acc.bank_code === 'yandex_split',
      });
      await sb.from('installment_plans').insert(schedule.plan);
      await sb.from('installment_payments').insert(schedule.payments);
      createdPlan = schedule.plan;
      createdPayments = schedule.payments;
    }

    return {
      transaction: { ...txData, amount: Number(txData.amount) } as Transaction,
      plan: createdPlan,
      payments: createdPayments,
    };
  }

  async updateTransactionCategory(id: string, categoryId: string | null): Promise<void> {
    if (isSqlBackendConfigured()) {
      const db = getSqlBackend();
      await db.sql`UPDATE transactions SET category_id = ${categoryId}, needs_review = FALSE WHERE id = ${id}`;
      return;
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      await mutateLocalDb((db) => {
        const tx = db.transactions.find((t) => t.id === id);
        if (tx) {
          tx.category_id = categoryId;
          tx.needs_review = false;
        }
      });
      return;
    }
    await sb
      .from('transactions')
      .update({ category_id: categoryId, needs_review: false })
      .eq('id', id);
  }

  async deleteTransaction(id: string): Promise<void> {
    if (isSqlBackendConfigured()) {
      const db = getSqlBackend();
      await db.sql`DELETE FROM transactions WHERE id = ${id}`;
      return;
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      await mutateLocalDb((db) => {
        db.transactions = db.transactions.filter((t) => t.id !== id);
      });
      return;
    }
    await sb.from('transactions').delete().eq('id', id);
  }

  async markInstallmentPaymentPaid(
    paymentId: string,
    paidFromAccountId?: string
  ): Promise<InstallmentPayment | null> {
    const nowIso = new Date().toISOString();

    if (isSqlBackendConfigured()) {
      const db = getSqlBackend();
      const payRows = await db.sql`SELECT * FROM installment_payments WHERE id = ${paymentId}`;
      const payRow = payRows[0] as Record<string, unknown> | undefined;
      if (!payRow || payRow.status === 'paid') {
        return payRow
          ? {
              id: String(payRow.id),
              plan_id: String(payRow.plan_id),
              payment_number: Number(payRow.payment_number),
              due_date: toDateOnly(payRow.due_date),
              amount: Number(payRow.amount),
              status: payRow.status as InstallmentPayment['status'],
              paid_at: payRow.paid_at ? toIsoString(payRow.paid_at) : null,
              paid_from_account_id: payRow.paid_from_account_id
                ? String(payRow.paid_from_account_id)
                : null,
              payment_transaction_id: payRow.payment_transaction_id
                ? String(payRow.payment_transaction_id)
                : null,
            }
          : null;
      }

      const planRows = await db.sql`SELECT * FROM installment_plans WHERE id = ${String(payRow.plan_id)}`;
      const plan = planRows[0] as Record<string, unknown> | undefined;
      const accRows = await db.sql`SELECT * FROM accounts WHERE is_archived = FALSE`;
      const accList = (accRows as Record<string, unknown>[]).map(mapAccountRow);

      const planAccount = plan ? accList.find((a) => a.id === String(plan.account_id)) : null;
      const sourceDebitAccount = paidFromAccountId
        ? accList.find((a) => a.id === paidFromAccountId)
        : accList.find((a) => a.bank_code === 'sber');

      let paymentTxId: string | null = null;
      const payAmount = Number(payRow.amount);

      if (sourceDebitAccount) {
        const res = await this.createTransaction({
          accountId: sourceDebitAccount.id,
          txType: 'installment_payment',
          fundsSource: 'own',
          amount: payAmount,
          merchant: `Платёж #${Number(payRow.payment_number)}: ${plan ? String(plan.title) : 'Рассрочка'}`,
          description: planAccount?.name ?? '',
          source: 'manual',
        });
        paymentTxId = res.transaction.id;
      }

      if (planAccount && planAccount.bank_code === 'halva') {
        const nextUsed = roundMoney(Math.max(0, planAccount.credit_limit_used - payAmount));
        await db.sql`
          UPDATE accounts SET credit_limit_used = ${nextUsed}, updated_at = ${nowIso}
          WHERE id = ${planAccount.id}
        `;
      }

      const updated = await db.sql`
        UPDATE installment_payments
        SET status = 'paid', paid_at = ${nowIso}, paid_from_account_id = ${sourceDebitAccount?.id ?? null}, payment_transaction_id = ${paymentTxId}
        WHERE id = ${paymentId}
        RETURNING *
      `;

      if (plan) {
        const siblings = await db.sql`SELECT status FROM installment_payments WHERE plan_id = ${String(plan.id)}`;
        if ((siblings as { status: string }[]).every((s) => s.status === 'paid')) {
          await db.sql`UPDATE installment_plans SET status = 'completed' WHERE id = ${String(plan.id)}`;
        }
      }

      const u = updated[0] as Record<string, unknown>;
      return {
        id: String(u.id),
        plan_id: String(u.plan_id),
        payment_number: Number(u.payment_number),
        due_date: toDateOnly(u.due_date),
        amount: Number(u.amount),
        status: u.status as InstallmentPayment['status'],
        paid_at: u.paid_at ? toIsoString(u.paid_at) : null,
        paid_from_account_id: u.paid_from_account_id ? String(u.paid_from_account_id) : null,
        payment_transaction_id: u.payment_transaction_id ? String(u.payment_transaction_id) : null,
      };
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      return mutateLocalDb((db) => {
        const payment = db.installment_payments.find((p) => p.id === paymentId);
        if (!payment || payment.status === 'paid') return payment ?? null;

        const plan = db.installment_plans.find((pl) => pl.id === payment.plan_id);
        const planAccount = plan ? db.accounts.find((a) => a.id === plan.account_id) : null;
        const sourceDebitAccount = paidFromAccountId
          ? db.accounts.find((a) => a.id === paidFromAccountId)
          : db.accounts.find((a) => !a.is_archived && a.bank_code === 'sber');

        let paymentTxId: string | null = null;

        if (sourceDebitAccount) {
          const tx: Transaction = {
            id: randomUUID(),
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

        return payment;
      });
    }

    const { data: payment } = await sb
      .from('installment_payments')
      .select('*')
      .eq('id', paymentId)
      .maybeSingle();
    if (!payment || payment.status === 'paid') return (payment as InstallmentPayment) ?? null;

    const { data: plan } = await sb
      .from('installment_plans')
      .select('*')
      .eq('id', payment.plan_id)
      .maybeSingle();
    const { data: accounts } = await sb.from('accounts').select('*');
    const accList = (accounts ?? []) as Account[];

    const planAccount = plan ? accList.find((a) => a.id === plan.account_id) : null;
    const sourceDebitAccount = paidFromAccountId
      ? accList.find((a) => a.id === paidFromAccountId)
      : accList.find((a) => !a.is_archived && a.bank_code === 'sber');

    let paymentTxId: string | null = null;
    if (sourceDebitAccount) {
      const res = await this.createTransaction({
        accountId: sourceDebitAccount.id,
        txType: 'installment_payment',
        fundsSource: 'own',
        amount: Number(payment.amount),
        merchant: `Платёж #${payment.payment_number}: ${plan?.title ?? 'Рассрочка'}`,
        description: planAccount?.name ?? '',
        source: 'manual',
      });
      paymentTxId = res.transaction.id;
    }

    if (planAccount && planAccount.bank_code === 'halva') {
      await sb
        .from('accounts')
        .update({
          credit_limit_used: roundMoney(
            Math.max(0, Number(planAccount.credit_limit_used) - Number(payment.amount))
          ),
          updated_at: nowIso,
        })
        .eq('id', planAccount.id);
    }

    const { data: updatedPayment } = await sb
      .from('installment_payments')
      .update({
        status: 'paid',
        paid_at: nowIso,
        paid_from_account_id: sourceDebitAccount?.id ?? null,
        payment_transaction_id: paymentTxId,
      })
      .eq('id', paymentId)
      .select('*')
      .single();

    if (plan) {
      const { data: siblings } = await sb
        .from('installment_payments')
        .select('status')
        .eq('plan_id', plan.id);
      if (siblings && siblings.every((s) => s.status === 'paid')) {
        await sb.from('installment_plans').update({ status: 'completed' }).eq('id', plan.id);
      }
    }

    return updatedPayment as InstallmentPayment;
  }

  async addIngestLog(log: Omit<IngestLog, 'id' | 'created_at'>): Promise<void> {
    const id = randomUUID();
    const createdAt = new Date().toISOString();

    if (isSqlBackendConfigured()) {
      const db = getSqlBackend();
      await db.sql`
        INSERT INTO ingest_logs (id, raw_text, source_channel, status, transaction_id, error_message, created_at)
        VALUES (${id}, ${log.raw_text}, ${log.source_channel}, ${log.status}, ${log.transaction_id}, ${log.error_message}, ${createdAt})
      `;
      return;
    }

    const sb = getSupabaseAdmin();
    const record: IngestLog = { ...log, id, created_at: createdAt };
    if (!sb) {
      await mutateLocalDb((db) => {
        db.ingest_logs.unshift(record);
        db.ingest_logs = db.ingest_logs.slice(0, 100);
      });
      return;
    }
    await sb.from('ingest_logs').insert(record);
  }

  async getSecurity(): Promise<AppSecurity> {
    const snap = await this.getSnapshot();
    return snap.app_security;
  }

  async updateSecurity(patch: {
    pin_hash?: string | null;
    pin_salt?: string | null;
    webauthn_credentials?: WebAuthnCredentialRecord[];
    theme_accent?: ThemeAccent;
  }): Promise<AppSecurity> {
    const nowIso = new Date().toISOString();

    if (isSqlBackendConfigured()) {
      const db = getSqlBackend();
      const current = await this.getSecurity();
      const next: AppSecurity = {
        ...current,
        ...patch,
        id: 1,
        updated_at: nowIso,
      };
      const credsJson = JSON.stringify(next.webauthn_credentials ?? []);
      await db.sql`
        INSERT INTO app_security (id, pin_hash, pin_salt, webauthn_credentials, theme_accent, updated_at)
        VALUES (1, ${next.pin_hash}, ${next.pin_salt}, ${credsJson}::jsonb, ${next.theme_accent}, ${nowIso})
        ON CONFLICT (id) DO UPDATE SET
          pin_hash = EXCLUDED.pin_hash,
          pin_salt = EXCLUDED.pin_salt,
          webauthn_credentials = EXCLUDED.webauthn_credentials,
          theme_accent = EXCLUDED.theme_accent,
          updated_at = EXCLUDED.updated_at
      `;
      return next;
    }

    const sb = getSupabaseAdmin();
    if (!sb) {
      return mutateLocalDb((db) => {
        db.app_security = {
          ...db.app_security,
          ...patch,
          id: 1,
          updated_at: nowIso,
        };
        return db.app_security;
      });
    }

    const { data } = await sb
      .from('app_security')
      .upsert({ id: 1, ...patch, updated_at: nowIso })
      .select('*')
      .single();
    return data as AppSecurity;
  }
}

export const financeRepo = new FinanceRepository();
