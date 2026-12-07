'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  FileUp,
  Plus,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type {
  Account,
  Category,
  CategoryBreakdownItem,
  DashboardKPIs,
  MonthlyTrendPoint,
  Transaction,
  UpcomingPaymentItem,
} from '@/types/finance';
import { AppShell } from '@/components/layout/AppShell';
import { AddCardModal } from '@/components/accounts/AddCardModal';
import { BankMiniCard } from '@/components/accounts/BankMiniCard';
import { TransactionRow } from '@/components/transactions/TransactionRow';
import { BANK_VISUALS, formatRub, formatShortDate, getDayGroupLabel } from '@/lib/format';

interface DashboardResponse {
  kpis: DashboardKPIs;
  accounts: Account[];
  allAccounts?: Account[];
  categories: Category[];
  categoryBreakdown: CategoryBreakdownItem[];
  totalPeriodSpend: number;
  monthlyTrend: MonthlyTrendPoint[];
  upcomingPayments: UpcomingPaymentItem[];
  reviewQueue: Transaction[];
  recentTransactions: Transaction[];
  storageMode: 'postgres' | 'netlify' | 'supabase' | 'local';
}

export default function DashboardPage() {
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('month');
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [addCardOpen, setAddCardOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch(`/api/dashboard?period=${period}`, { cache: 'no-store' });
      if (res.status === 401) return;
      if (res.ok) {
        const json = (await res.json()) as DashboardResponse;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const accounts = data?.accounts ?? [];
  const allAccounts = data?.allAccounts ?? accounts;
  const categories = data?.categories ?? [];
  const accMap = useMemo(() => new Map(allAccounts.map((a) => [a.id, a])), [allAccounts]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filteredRecent = useMemo(() => {
    const txs = data?.recentTransactions ?? [];
    if (accountFilter === 'all') return txs;
    return txs.filter((t) => accMap.get(t.account_id)?.slug === accountFilter);
  }, [data?.recentTransactions, accountFilter, accMap]);

  const groupedRecent = useMemo(() => {
    const groups: { label: string; items: Transaction[] }[] = [];
    for (const tx of filteredRecent) {
      const label = getDayGroupLabel(tx.occurred_at);
      const last = groups[groups.length - 1];
      if (last && last.label === label) {
        last.items.push(tx);
      } else {
        groups.push({ label, items: [tx] });
      }
    }
    return groups;
  }, [filteredRecent]);

  const handleAssignCategory = async (txId: string, categoryId: string) => {
    await fetch('/api/transactions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: txId, categoryId }),
    });
    loadDashboard();
  };

  // Donut chart gradient stops
  const donutGradient = useMemo(() => {
    const items = data?.categoryBreakdown ?? [];
    if (items.length === 0) return 'conic-gradient(#1F2433 0% 100%)';
    let acc = 0;
    const stops = items.slice(0, 6).map((item) => {
      const start = acc;
      acc += item.percent;
      return `${item.colorHex} ${start}% ${Math.min(acc, 100)}%`;
    });
    if (acc < 100) stops.push(`#242938 ${acc}% 100%`);
    return `conic-gradient(${stops.join(', ')})`;
  }, [data?.categoryBreakdown]);

  const maxTrendValue = useMemo(() => {
    const pts = data?.monthlyTrend ?? [];
    return Math.max(1, ...pts.map((p) => Math.max(p.expense, p.income)));
  }, [data?.monthlyTrend]);

  const nextSplitPayment = useMemo(() => {
    const first = data?.upcomingPayments.find((p) => p.account_slug === 'yandex_split');
    return first ? `${formatShortDate(first.due_date)} · ${formatRub(first.amount)}` : null;
  }, [data?.upcomingPayments]);

  return (
    <AppShell accounts={accounts} categories={categories} onDataChanged={loadDashboard}>
      <div className="space-y-6">
        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Финансовый пульс
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 mt-0.5 flex items-center gap-2">
              <span>Свои деньги, лимит Халвы и рассрочки Сплита — раздельно</span>
              {data && (
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/5 border border-white/10 text-zinc-400">
                  {data.storageMode === 'postgres'
                    ? 'PostgreSQL'
                    : data.storageMode === 'netlify'
                      ? 'Netlify Postgres'
                      : data.storageMode === 'supabase'
                        ? 'Supabase Cloud'
                        : 'Локальная БД'}
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/import"
              className="px-3.5 py-2 rounded-xl bg-[#12141C] border border-white/10 text-xs font-medium text-zinc-200 hover:border-white/25 flex items-center gap-1.5 transition"
            >
              <FileUp className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
              Загрузить выписку
            </Link>
          </div>
        </header>

        {/* 3 Core KPI Bento Neon Cards (strictly separated) */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* 1. Real Own Funds */}
          <div className="bento-card bento-neon-emerald p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-300/90 flex items-center gap-1.5">
                <Wallet className="w-4 h-4" />
                Реальный остаток своих
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                4 карты
              </span>
            </div>
            <div className="mt-3 text-2xl xl:text-[28px] font-bold tabular-nums whitespace-nowrap text-white">
              {loading ? '...' : formatRub(data?.kpis.realOwnBalance ?? 0)}
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-zinc-400">
              <span>Доход за месяц:</span>
              <span className="font-semibold tabular-nums text-emerald-400">
                +{formatRub(data?.kpis.monthlyIncome ?? 0)}
              </span>
            </div>
          </div>

          {/* 2. Halva Available Borrowed Limit */}
          <div className="bento-card bento-neon-violet p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-violet-300/90 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Доступные заёмные (Халва)
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300">
                Лимит
              </span>
            </div>
            <div className="mt-3 text-2xl xl:text-[28px] font-bold tabular-nums whitespace-nowrap text-white">
              {loading ? '...' : formatRub(data?.kpis.availableCreditLimit ?? 0)}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 text-xs text-zinc-400">
              <span className="truncate">Исп. из {formatRub(data?.kpis.halvaCreditLimitTotal ?? 0)}:</span>
              <span className="font-semibold tabular-nums whitespace-nowrap text-orange-300">
                {formatRub(data?.kpis.halvaCreditLimitUsed ?? 0)}
              </span>
            </div>
          </div>

          {/* 3. Upcoming 30-day Installment Payments */}
          <div className="bento-card bento-neon-amber p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-amber-300/90 flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4" />
                Предстоящие списания (30 дн)
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300">
                Сплит + Халва
              </span>
            </div>
            <div className="mt-3 text-2xl xl:text-[28px] font-bold tabular-nums whitespace-nowrap text-white">
              {loading ? '...' : formatRub(data?.kpis.upcoming30dPayments ?? 0)}
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-zinc-400">
              <span>Весь долг по Сплиту:</span>
              <span className="font-semibold tabular-nums text-amber-300">
                {formatRub(data?.kpis.yandexSplitTotalDebt ?? 0)}
              </span>
            </div>
          </div>
        </section>

        {/* Stylized Bank Cards Showcase (Swipeable Carousel on Mobile, Grid on Desktop) */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-200">
              Счета и рассрочки ({accounts.length})
            </h2>
            <button
              type="button"
              onClick={() => setAddCardOpen(true)}
              className="px-3 py-1 rounded-xl bg-white/5 border border-white/10 hover:border-white/25 text-xs font-medium text-white flex items-center gap-1 transition"
            >
              <Plus className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
              Добавить карту
            </button>
          </div>
          <div className="flex lg:grid lg:grid-cols-5 gap-3 overflow-x-auto no-scrollbar pb-1">
            {accounts.map((acc) => (
              <BankMiniCard
                key={acc.id}
                account={acc}
                splitDebt={data?.kpis.yandexSplitTotalDebt ?? 0}
                nextPaymentLabel={acc.bank_code === 'yandex_split' ? nextSplitPayment : null}
              />
            ))}
          </div>
        </section>

        {/* Period Switcher + Analytics + Action Queues */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left/Center Charts (7 cols) */}
          <div className="xl:col-span-7 space-y-5">
            <div className="bento-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-white">Расходы по категориям</h2>
                  <p className="text-xs text-zinc-400">Без учёта внутренних переводов</p>
                </div>
                <div className="flex p-1 rounded-xl bg-black/40 border border-white/5">
                  {(
                    [
                      { id: 'week', label: 'Неделя' },
                      { id: 'month', label: 'Месяц' },
                      { id: 'year', label: 'Год' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPeriod(p.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                        period === p.id
                          ? 'accent-gradient-bg text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-6">
                {/* Donut Chart */}
                <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                  <div
                    className="w-full h-full rounded-full"
                    style={{ background: donutGradient }}
                  />
                  <div className="absolute inset-4 rounded-full bg-[#12141C] flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] text-zinc-400 uppercase">Потрачено</span>
                    <span className="text-base font-bold tabular-nums text-white mt-0.5">
                      {formatRub(data?.totalPeriodSpend ?? 0)}
                    </span>
                  </div>
                </div>

                {/* Category Legend */}
                <div className="flex-1 w-full space-y-2.5">
                  {(data?.categoryBreakdown ?? []).slice(0, 5).map((cat) => (
                    <div key={cat.slug} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 text-zinc-200">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: cat.colorHex }}
                          />
                          {cat.name}
                        </span>
                        <span className="font-semibold tabular-nums text-white">
                          {formatRub(cat.amount)}{' '}
                          <span className="text-zinc-500 font-normal">({cat.percent}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${cat.percent}%`,
                            backgroundColor: cat.colorHex,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                  {data && data.categoryBreakdown.length === 0 && (
                    <p className="text-xs text-zinc-500">За выбранный период расходов нет.</p>
                  )}
                </div>
              </div>
            </div>

            {/* 6-Month Capsule Bar Chart */}
            <div className="bento-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">Динамика за 6 месяцев</h2>
                <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" /> Доходы
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    />{' '}
                    Расходы
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-36 pt-3">
                {(data?.monthlyTrend ?? []).map((pt) => {
                  const expH = Math.max(8, Math.round((pt.expense / maxTrendValue) * 100));
                  const incH = Math.max(8, Math.round((pt.income / maxTrendValue) * 100));
                  return (
                    <div key={pt.monthKey} className="flex flex-col items-center gap-2 h-full justify-end">
                      <div className="flex items-end gap-1.5 h-24 w-full justify-center">
                        <div
                          title={`Доход: ${formatRub(pt.income)}`}
                          className="w-2.5 sm:w-3.5 rounded-full bg-emerald-500/40 border border-emerald-400/50 transition-all"
                          style={{ height: `${pt.income > 0 ? incH : 6}%` }}
                        />
                        <div
                          title={`Расход: ${formatRub(pt.expense)}`}
                          className="w-2.5 sm:w-3.5 rounded-full accent-gradient-bg transition-all"
                          style={{ height: `${pt.expense > 0 ? expH : 6}%` }}
                        />
                      </div>
                      <span className="text-[11px] text-zinc-400">{pt.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Upcoming Payments + Review Queue (5 cols) */}
          <div className="xl:col-span-5 space-y-5">
            {/* Upcoming Split & Halva Payments */}
            <div className="bento-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Календарь платежей
                </h2>
                <Link
                  href="/accounts/yandex_split"
                  className="text-xs text-zinc-400 hover:text-white flex items-center gap-0.5"
                >
                  Все <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="space-y-2">
                {(data?.upcomingPayments ?? []).slice(0, 4).map((p) => (
                  <Link
                    key={p.id}
                    href={`/accounts/${p.account_slug}`}
                    className="flex items-center justify-between p-3 rounded-2xl bg-black/30 border border-white/5 hover:border-white/15 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{p.plan_title}</div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        {p.account_name} · Платёж {p.payment_number}/{p.total_payments} ·{' '}
                        {formatShortDate(p.due_date)}
                      </div>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-amber-300 shrink-0 ml-2">
                      {formatRub(p.amount)}
                    </span>
                  </Link>
                ))}
                {data && data.upcomingPayments.length === 0 && (
                  <p className="text-xs text-zinc-500">Предстоящих платежей нет.</p>
                )}
              </div>
            </div>

            {/* Review Queue ("На разбор") */}
            <div className="bento-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400" />
                  На разбор
                </h2>
                <span className="text-xs px-2 py-0.5 rounded-full bg-white/5 text-zinc-300 tabular-nums">
                  {data?.reviewQueue.length ?? 0}
                </span>
              </div>

              {(data?.reviewQueue ?? []).length === 0 ? (
                <div className="flex items-center gap-2 text-xs text-emerald-400 py-2">
                  <CheckCircle2 className="w-4 h-4" />
                  Все входящие пуши и операции распределены!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(data?.reviewQueue ?? []).slice(0, 3).map((tx) => (
                    <div
                      key={tx.id}
                      className="p-3 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-white truncate">
                          {tx.merchant}
                        </span>
                        <span className="text-xs font-bold tabular-nums text-white shrink-0">
                          {formatRub(tx.amount)}
                        </span>
                      </div>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) handleAssignCategory(tx.id, e.target.value);
                        }}
                        className="w-full rounded-xl bg-[#0B0D13] border border-white/10 px-2.5 py-1.5 text-xs text-zinc-200 outline-none"
                      >
                        <option value="" disabled>
                          Выбрать категорию...
                        </option>
                        {categories
                          .filter((c) => c.kind === 'expense')
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Unified Transaction Feed */}
        <section className="bento-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-white">Последние операции</h2>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setAccountFilter('all')}
                className={`px-3 py-1 rounded-full text-xs font-medium shrink-0 transition ${
                  accountFilter === 'all'
                    ? 'accent-gradient-bg text-white'
                    : 'bg-white/5 text-zinc-400 hover:text-white'
                }`}
              >
                Все карты
              </button>
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setAccountFilter(acc.slug)}
                  className={`px-3 py-1 rounded-full text-xs font-medium shrink-0 transition ${
                    accountFilter === acc.slug
                      ? 'accent-gradient-bg text-white'
                      : 'bg-white/5 text-zinc-400 hover:text-white'
                  }`}
                >
                  {acc.name !== BANK_VISUALS[acc.bank_code]?.shortName
                    ? acc.name
                    : BANK_VISUALS[acc.bank_code]?.shortName ?? acc.name}
                </button>
              ))}
              <Link
                href="/transactions"
                className="px-3 py-1 rounded-full text-xs text-zinc-300 hover:text-white bg-white/5 shrink-0"
              >
                Вся лента →
              </Link>
            </div>
          </div>

          <div className="space-y-4">
            {groupedRecent.map((group) => (
              <div key={group.label} className="space-y-2">
                <div className="text-[11px] font-semibold tracking-wider text-zinc-500 px-1">
                  {group.label}
                </div>
                <div className="space-y-2">
                  {group.items.map((tx) => (
                    <TransactionRow
                      key={tx.id}
                      tx={tx}
                      account={accMap.get(tx.account_id)}
                      targetAccount={
                        tx.transfer_to_account_id ? accMap.get(tx.transfer_to_account_id) : undefined
                      }
                      category={tx.category_id ? catMap.get(tx.category_id) : undefined}
                    />
                  ))}
                </div>
              </div>
            ))}
            {groupedRecent.length === 0 && (
              <p className="text-sm text-zinc-500 py-4 text-center">
                Операций по выбранной карте пока нет.
              </p>
            )}
          </div>
        </section>
      </div>

      <AddCardModal
        open={addCardOpen}
        onClose={() => setAddCardOpen(false)}
        onCreated={loadDashboard}
      />
    </AppShell>
  );
}
