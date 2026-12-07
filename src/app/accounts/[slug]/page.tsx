'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CalendarCheck, CheckCircle2, Trash2 } from 'lucide-react';
import type { Account, Category, InstallmentPayment, InstallmentPlan, Transaction } from '@/types/finance';
import { AppShell } from '@/components/layout/AppShell';
import {
  BankBrandLogo,
  BankCardArtwork,
  EmvChip,
  getCardRingClass,
  isLightSurfaceCard,
  MirBadge,
  SplitZeroPill,
} from '@/components/accounts/BankCardArtwork';
import { useAppTheme } from '@/components/theme/ThemeProvider';
import { TransactionRow } from '@/components/transactions/TransactionRow';
import { BANK_VISUALS, formatRub, formatShortDate } from '@/lib/format';

interface AccountDetailPayload {
  account: Account;
  allAccounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  balanceHistory: { date: string; balance: number }[];
  plans: InstallmentPlan[];
  payments: InstallmentPayment[];
}

export default function AccountDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = params.slug;
  const [data, setData] = useState<AccountDetailPayload | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payFromId, setPayFromId] = useState<string>('');
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const loadAccount = useCallback(async () => {
    const res = await fetch(`/api/accounts/${slug}`, { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as AccountDetailPayload;
      setData(json);
      if (!payFromId) {
        const sber = json.allAccounts.find((a) => a.bank_code === 'sber');
        if (sber) setPayFromId(sber.id);
      }
    }
  }, [slug, payFromId]);

  const handleArchiveCard = async () => {
    setArchiving(true);
    try {
      const res = await fetch(`/api/accounts/${slug}`, { method: 'DELETE' });
      if (res.ok) router.push('/');
    } finally {
      setArchiving(false);
    }
  };

  useEffect(() => {
    loadAccount();
  }, [loadAccount]);

  const accounts = data?.allAccounts ?? [];
  const categories = data?.categories ?? [];
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const planMap = useMemo(
    () => new Map((data?.plans ?? []).map((p) => [p.id, p])),
    [data?.plans]
  );

  const handleMarkPaid = async (paymentId: string) => {
    setPayingId(paymentId);
    try {
      await fetch('/api/installments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId, paidFromAccountId: payFromId || undefined }),
      });
      await loadAccount();
    } finally {
      setPayingId(null);
    }
  };

  // Build SVG polyline points for balance history
  const svgPoints = useMemo(() => {
    const pts = data?.balanceHistory ?? [];
    if (pts.length === 0) return '';
    if (pts.length === 1) return '0,45 300,45';
    const min = Math.min(...pts.map((p) => p.balance));
    const max = Math.max(...pts.map((p) => p.balance));
    const span = Math.max(1, max - min);
    return pts
      .map((p, i) => {
        const x = Math.round((i / (pts.length - 1)) * 300);
        const y = Math.round(80 - ((p.balance - min) / span) * 65);
        return `${x},${y}`;
      })
      .join(' ');
  }, [data?.balanceHistory]);

  const { accent } = useAppTheme();
  const account = data?.account;
  const vis = account ? BANK_VISUALS[account.bank_code] : null;
  const lightSurface = account ? isLightSurfaceCard(account.bank_code, accent) : false;
  const ringClass = account ? getCardRingClass(account.bank_code, accent) : 'border-white/10';
  const availableCredit = account
    ? Math.max(0, account.credit_limit_total - account.credit_limit_used)
    : 0;

  return (
    <AppShell
      accounts={accounts}
      categories={categories}
      defaultAccountId={account?.id}
      onDataChanged={loadAccount}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-2 rounded-xl bg-[#12141C] border border-white/10 text-zinc-400 hover:text-white"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-white">{account?.name ?? 'Загрузка...'}</h1>
              <p className="text-xs text-zinc-400">
                {vis?.subtitle} {account?.last4 ? `· Карта ••${account.last4}` : ''}
              </p>
            </div>
          </div>

          {account && !account.is_archived && (
            <div className="flex items-center gap-2">
              {confirmArchive ? (
                <>
                  <button
                    type="button"
                    disabled={archiving}
                    onClick={handleArchiveCard}
                    className="px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-50"
                  >
                    {archiving ? 'Архивация...' : 'Подтвердить удаление'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmArchive(false)}
                    className="px-3 py-2 rounded-xl bg-white/5 text-xs text-zinc-300"
                  >
                    Отмена
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmArchive(true)}
                  className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 hover:border-rose-500/40 text-xs text-zinc-300 hover:text-rose-300 flex items-center gap-1.5 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Удалить карту
                </button>
              )}
            </div>
          )}
        </div>

        {account && vis && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Card Balance & Halva Dual-Pocket */}
            <div
              className={`relative overflow-hidden lg:col-span-5 rounded-[24px] border ${ringClass} p-6 space-y-5 shadow-xl`}
            >
              <BankCardArtwork bank={account.bank_code} accent={accent} />

              <div className="relative z-10 flex items-center justify-between">
                <BankBrandLogo bank={account.bank_code} accent={accent} />
                {account.account_type !== 'bnpl' ? (
                  <div className="flex items-center gap-2">
                    <EmvChip dark={account.bank_code === 'halva' || account.bank_code === 'yandex_pay'} />
                    <MirBadge lightSurface={lightSurface} />
                  </div>
                ) : (
                  <SplitZeroPill label="2 / 4 / 6 мес" accent={accent} />
                )}
              </div>

              <div className="relative z-10">
                {account.account_type === 'hybrid' ? (
                  <div className="space-y-4 pt-2">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className={`text-xs ${lightSurface ? 'text-zinc-700' : 'text-white/75'}`}>
                          Свои средства
                        </div>
                        <div
                          className={`text-2xl font-bold tabular-nums mt-1 ${
                            lightSurface ? 'text-emerald-700' : 'text-emerald-300'
                          }`}
                        >
                          {formatRub(account.own_balance)}
                        </div>
                      </div>
                      <div>
                        <div className={`text-xs ${lightSurface ? 'text-zinc-700' : 'text-white/75'}`}>
                          Доступно заёмных
                        </div>
                        <div
                          className={`text-2xl font-bold tabular-nums mt-1 ${
                            lightSurface ? 'text-zinc-950' : 'text-white'
                          }`}
                        >
                          {formatRub(availableCredit)}
                        </div>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div
                        className={`flex justify-between text-xs ${
                          lightSurface ? 'text-zinc-700' : 'text-white/75'
                        }`}
                      >
                        <span>Использовано рассрочки:</span>
                        <span
                          className={`tabular-nums font-medium ${
                            lightSurface ? 'text-pink-700' : 'text-pink-200'
                          }`}
                        >
                          {formatRub(account.credit_limit_used)} / {formatRub(account.credit_limit_total)}
                        </span>
                      </div>
                      <div
                        className={`h-2 rounded-full overflow-hidden ${
                          lightSurface ? 'bg-black/15' : 'bg-black/40'
                        }`}
                      >
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#FF1F7A] to-[#FF7A59]"
                          style={{
                            width: `${
                              account.credit_limit_total > 0
                                ? Math.min(
                                    100,
                                    Math.round((account.credit_limit_used / account.credit_limit_total) * 100)
                                  )
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ) : account.account_type === 'bnpl' ? (
                  <div>
                    <div className={`text-xs ${lightSurface ? 'text-zinc-700' : 'text-white/75'}`}>
                      Остаток к оплате по активным сплитам
                    </div>
                    <div
                      className={`text-3xl font-bold tabular-nums mt-1 ${
                        lightSurface ? 'text-zinc-950' : 'text-white'
                      }`}
                    >
                      {formatRub(
                        (data?.payments ?? [])
                          .filter((p) => p.status !== 'paid')
                          .reduce((s, p) => s + p.amount, 0)
                      )}
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className={`text-xs ${lightSurface ? 'text-zinc-700' : 'text-white/75'}`}>
                      Текущий баланс
                    </div>
                    <div
                      className={`text-3xl font-bold tabular-nums mt-1 ${
                        lightSurface ? 'text-zinc-950' : 'text-white'
                      }`}
                    >
                      {formatRub(account.own_balance)}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Balance History Chart */}
            <div className="lg:col-span-7 bento-card p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-white">Изменение остатка</h2>
                <span className="text-xs text-zinc-500">
                  {data?.balanceHistory.length ?? 0} точек
                </span>
              </div>
              <svg viewBox="0 0 300 90" className="w-full h-28 overflow-visible">
                <polyline
                  fill="none"
                  stroke="var(--accent-primary)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={svgPoints}
                />
              </svg>
              <div className="flex justify-between text-[11px] text-zinc-500 mt-2">
                <span>{data?.balanceHistory[0]?.date ?? ''}</span>
                <span>{data?.balanceHistory[data.balanceHistory.length - 1]?.date ?? ''}</span>
              </div>
            </div>
          </div>
        )}

        {/* Installment Calendar for Yandex Split & Halva */}
        {(account?.bank_code === 'yandex_split' || account?.bank_code === 'halva') && (
          <section className="bento-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-amber-400" />
                  Календарь обязательных платежей
                </h2>
                <p className="text-xs text-zinc-400">
                  {account.bank_code === 'halva'
                    ? 'При оплате лимит Халвы восстанавливается автоматически'
                    : 'График списаний по частям (2, 4 или 6 месяцев)'}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-zinc-400">Списывать с:</span>
                <select
                  value={payFromId}
                  onChange={(e) => setPayFromId(e.target.value)}
                  className="rounded-xl bg-[#0B0D13] border border-white/10 px-3 py-1.5 text-white outline-none"
                >
                  {accounts
                    .filter((a) => a.account_type !== 'bnpl')
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(data?.payments ?? []).map((p) => {
                const plan = planMap.get(p.plan_id);
                const isPaid = p.status === 'paid';
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border ${
                      isPaid
                        ? 'bg-emerald-500/5 border-emerald-500/20 opacity-70'
                        : 'bg-black/30 border-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {plan?.title ?? 'Рассрочка'}
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        Платёж #{p.payment_number} · {formatShortDate(p.due_date)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-bold tabular-nums text-white">
                        {formatRub(p.amount)}
                      </span>
                      {isPaid ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" /> Оплачен
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={payingId === p.id}
                          onClick={() => handleMarkPaid(p.id)}
                          className="px-3 py-1.5 rounded-xl accent-gradient-bg text-white text-xs font-medium disabled:opacity-50"
                        >
                          {payingId === p.id ? '...' : 'Оплатить'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {(data?.payments ?? []).length === 0 && (
                <p className="text-xs text-zinc-500">График платежей пока пуст.</p>
              )}
            </div>
          </section>
        )}

        {/* Card-only Transaction History */}
        <section className="bento-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">История операций по карте</h2>
          <div className="space-y-2">
            {(data?.transactions ?? []).map((tx) => (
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
            {(data?.transactions ?? []).length === 0 && (
              <p className="text-xs text-zinc-500 py-4 text-center">
                Операций по этой карте пока нет.
              </p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
