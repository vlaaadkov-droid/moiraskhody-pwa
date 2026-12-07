'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Lightbulb, TrendingUp } from 'lucide-react';
import type {
  Account,
  Category,
  CategoryBreakdownItem,
  DashboardKPIs,
  MonthlyTrendPoint,
} from '@/types/finance';
import { AppShell } from '@/components/layout/AppShell';
import { CategoryIcon } from '@/components/icons/CategoryIcon';
import { formatRub } from '@/lib/format';

interface AnalyticsPayload {
  kpis: DashboardKPIs;
  accounts: Account[];
  categories: Category[];
  categoryBreakdown: CategoryBreakdownItem[];
  totalPeriodSpend: number;
  monthlyTrend: MonthlyTrendPoint[];
}

export default function AnalyticsPage() {
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('month');
  const [data, setData] = useState<AnalyticsPayload | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/dashboard?period=${period}`, { cache: 'no-store' });
    if (res.ok) setData((await res.json()) as AnalyticsPayload);
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  const maxSpend = useMemo(
    () => Math.max(1, ...(data?.monthlyTrend.map((m) => m.expense) ?? [1])),
    [data?.monthlyTrend]
  );

  const topCategory = data?.categoryBreakdown[0];

  return (
    <AppShell
      accounts={data?.accounts ?? []}
      categories={data?.categories ?? []}
      onDataChanged={load}
    >
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white">Аналитика и бюджет</h1>
            <p className="text-xs text-zinc-400">
              Реальные траты без внутренних переводов · Свои и заёмные раздельно
            </p>
          </div>
          <div className="flex p-1 rounded-xl bg-[#12141C] border border-white/10">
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
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
                  period === p.id ? 'accent-gradient-bg text-white' : 'text-zinc-400'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </header>

        {/* Capsule Bar Chart (inspired by user's mobile reference) */}
        <section className="bento-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
              Динамика расходов по месяцам
            </h2>
            <span className="text-sm font-bold tabular-nums text-white">
              {formatRub(data?.totalPeriodSpend ?? 0)}
            </span>
          </div>

          <div className="grid grid-cols-6 gap-3 sm:gap-6 items-end h-44 pt-4">
            {(data?.monthlyTrend ?? []).map((pt, idx) => {
              const pct = Math.max(10, Math.round((pt.expense / maxSpend) * 100));
              const isLatest = idx === (data?.monthlyTrend.length ?? 0) - 1;
              return (
                <div key={pt.monthKey} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[10px] tabular-nums text-zinc-400">
                    {pt.expense > 0 ? `${Math.round(pt.expense / 1000)}к` : '0'}
                  </span>
                  <div className="w-full max-w-[34px] h-28 rounded-full bg-white/[0.04] flex items-end p-1">
                    <div
                      className={`w-full rounded-full transition-all ${
                        isLatest ? 'accent-gradient-bg' : 'bg-white/20'
                      }`}
                      style={{ height: `${pt.expense > 0 ? pct : 10}%` }}
                    />
                  </div>
                  <span className="text-xs text-zinc-300">{pt.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Smart Insight Card (from reference) */}
        <section className="bento-card p-5 border-l-4 border-l-[var(--accent-primary)] flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] flex items-center justify-center shrink-0">
            <Lightbulb className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="space-y-1">
            <div className="text-sm font-semibold text-white">Финансовый инсайт</div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              {topCategory ? (
                <>
                  Главная статья расходов за период — <strong className="text-white">{topCategory.name}</strong> (
                  <span className="tabular-nums">{formatRub(topCategory.amount)}</span>, {topCategory.percent}% от всех трат).
                  Заёмные расходы по Халве за месяц:{' '}
                  <span className="tabular-nums text-orange-300">
                    {formatRub(data?.kpis.monthlyExpenseCredit ?? 0)}
                  </span>
                  , обязательные списания в ближайшие 30 дней:{' '}
                  <span className="tabular-nums text-amber-300">
                    {formatRub(data?.kpis.upcoming30dPayments ?? 0)}
                  </span>
                  .
                </>
              ) : (
                'Добавьте операции или загрузите выписку, чтобы увидеть распределение трат по категориям.'
              )}
            </p>
          </div>
        </section>

        {/* Top Categories & Budgets */}
        <section className="bento-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">Топ категорий и лимиты</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {(data?.categoryBreakdown ?? []).map((cat) => {
              const budgetPct = cat.budget ? Math.round((cat.amount / cat.budget) * 100) : null;
              const overBudget = budgetPct !== null && budgetPct > 100;
              return (
                <div
                  key={cat.slug}
                  className="p-4 rounded-2xl bg-black/30 border border-white/5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${cat.colorHex}22`, color: cat.colorHex }}
                      >
                        <CategoryIcon name={cat.icon} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">{cat.name}</div>
                        <div className="text-[11px] text-zinc-400">
                          {cat.percent}% от трат
                          {cat.budget ? ` · Лимит ${formatRub(cat.budget)}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold tabular-nums text-white">
                        {formatRub(cat.amount)}
                      </div>
                      {budgetPct !== null && (
                        <div
                          className={`text-[11px] font-semibold tabular-nums ${
                            overBudget ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {budgetPct}%
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, budgetPct ?? cat.percent)}%`,
                        backgroundColor: overBudget ? '#EF4444' : cat.colorHex,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
