'use client';

import React, { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import type { Account, Category, FundsSource, TxType } from '@/types/finance';
import { CategoryIcon } from '@/components/icons/CategoryIcon';
import { formatRub } from '@/lib/format';

interface QuickEntryModalProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  categories: Category[];
  defaultAccountId?: string;
  onCreated: () => void;
}

type EntryMode = 'expense' | 'income' | 'transfer' | 'split';

export function QuickEntryModal({
  open,
  onClose,
  accounts,
  categories,
  defaultAccountId,
  onCreated,
}: QuickEntryModalProps) {
  const debitAccounts = useMemo(
    () => accounts.filter((a) => a.account_type !== 'bnpl'),
    [accounts]
  );
  const splitAccount = useMemo(
    () => accounts.find((a) => a.bank_code === 'yandex_split'),
    [accounts]
  );
  const halvaAccount = useMemo(
    () => accounts.find((a) => a.bank_code === 'halva'),
    [accounts]
  );

  const [mode, setMode] = useState<EntryMode>('expense');
  const [amountStr, setAmountStr] = useState('');
  const [accountId, setAccountId] = useState<string>(
    defaultAccountId || debitAccounts[0]?.id || ''
  );
  const [transferToId, setTransferToId] = useState<string>(debitAccounts[1]?.id || '');
  const [fundsSource, setFundsSource] = useState<FundsSource>('own');
  const [categoryId, setCategoryId] = useState<string>(categories[0]?.id || '');
  const [merchant, setMerchant] = useState('');
  const [occurredDate, setOccurredDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [splitProvider, setSplitProvider] = useState<'yandex_split' | 'halva'>('yandex_split');
  const [monthsCount, setMonthsCount] = useState<number>(4);
  const [firstPaidNow, setFirstPaidNow] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedAccount = accounts.find((a) => a.id === accountId) ?? debitAccounts[0];
  const amount = Number.parseFloat(amountStr.replace(',', '.')) || 0;

  const visibleCategories = useMemo(() => {
    if (mode === 'income') {
      return categories.filter((c) => c.kind === 'income');
    }
    return categories.filter((c) => c.kind === 'expense').slice(0, 8);
  }, [categories, mode]);

  const schedulePreview = useMemo(() => {
    if (mode !== 'split' || amount <= 0) return [];
    const tranches = splitProvider === 'yandex_split' && monthsCount === 2 ? 4 : monthsCount;
    const base = Math.floor((amount / tranches) * 100) / 100;
    const rem = Math.round((amount - base * tranches) * 100) / 100;

    return Array.from({ length: tranches }, (_, i) => {
      const d = new Date(`${occurredDate}T00:00:00Z`);
      if (splitProvider === 'yandex_split' && monthsCount === 2) {
        d.setUTCDate(d.getUTCDate() + i * 14);
      } else if (splitProvider === 'yandex_split') {
        d.setUTCMonth(d.getUTCMonth() + i);
      } else {
        d.setUTCMonth(d.getUTCMonth() + i + 1);
      }
      return {
        num: i + 1,
        date: d.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' }),
        amount: i === tranches - 1 ? Math.round((base + rem) * 100) / 100 : base,
        paidNow: splitProvider === 'yandex_split' && firstPaidNow && i === 0,
      };
    });
  }, [mode, amount, splitProvider, monthsCount, occurredDate, firstPaidNow]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (amount <= 0) {
      setError('Введите сумму больше нуля');
      return;
    }

    setSubmitting(true);
    try {
      let targetAccountId = accountId || debitAccounts[0]?.id;
      let txType: TxType = mode === 'split' ? 'expense' : mode;
      let finalFunds: FundsSource =
        selectedAccount?.bank_code === 'halva' ? fundsSource : 'own';
      let installmentMonths: number | undefined;

      if (mode === 'split') {
        if (splitProvider === 'yandex_split' && splitAccount) {
          targetAccountId = splitAccount.id;
          finalFunds = 'credit';
        } else if (splitProvider === 'halva' && halvaAccount) {
          targetAccountId = halvaAccount.id;
          finalFunds = 'credit';
        }
        installmentMonths = monthsCount;
        txType = 'expense';
      }

      const res = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: targetAccountId,
          transferToAccountId: mode === 'transfer' ? transferToId : null,
          txType,
          fundsSource: finalFunds,
          amount,
          merchant:
            merchant.trim() ||
            (mode === 'transfer'
              ? 'Перевод между счетами'
              : mode === 'split'
                ? 'Покупка в рассрочку'
                : 'Покупка'),
          categoryId: mode === 'transfer' ? null : categoryId || null,
          occurredAt: new Date(`${occurredDate}T12:00:00`).toISOString(),
          installmentMonths,
          firstPaymentPaidNow: mode === 'split' && splitProvider === 'yandex_split' ? firstPaidNow : false,
        }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'Не удалось сохранить операцию');
      }

      setAmountStr('');
      setMerchant('');
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#0B0D13] border border-white/10 p-5 sm:p-6 shadow-2xl space-y-5"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Новая операция</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/5 text-zinc-400 hover:text-white"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Segmented Control */}
        <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-[#131620] border border-white/5">
          {(
            [
              { id: 'expense', label: 'Расход' },
              { id: 'income', label: 'Доход' },
              { id: 'transfer', label: 'Перевод' },
              { id: 'split', label: 'Сплит' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`py-2 text-xs sm:text-sm font-medium rounded-xl transition-all ${
                mode === tab.id
                  ? 'accent-gradient-bg text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Large Tabular Amount Input (from reference) */}
        <div className="rounded-2xl bg-[#131620] border border-white/5 p-5 text-center">
          <div className="text-[11px] uppercase tracking-wider text-zinc-400 mb-1">
            {mode === 'income'
              ? 'Сумма поступления'
              : mode === 'transfer'
                ? 'Сумма перевода'
                : mode === 'split'
                  ? 'Общая сумма рассрочки'
                  : 'Сумма списания'}
          </div>
          <div className="flex items-center justify-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder="0"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              className="w-44 bg-transparent text-center text-4xl font-bold tabular-nums text-white outline-none placeholder:text-zinc-600"
              autoFocus
            />
            <span className="text-2xl font-semibold text-zinc-400">₽</span>
          </div>
        </div>

        {/* Account Selection / Split Provider */}
        {mode === 'split' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSplitProvider('yandex_split');
                  setMonthsCount(4);
                }}
                className={`p-3 rounded-2xl border text-left transition ${
                  splitProvider === 'yandex_split'
                    ? 'border-violet-500 bg-violet-500/15 text-white'
                    : 'border-white/10 bg-[#131620] text-zinc-400'
                }`}
              >
                <div className="text-sm font-semibold">Яндекс Сплит</div>
                <div className="text-[11px] opacity-75">2, 4 или 6 месяцев</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSplitProvider('halva');
                  setMonthsCount(6);
                }}
                className={`p-3 rounded-2xl border text-left transition ${
                  splitProvider === 'halva'
                    ? 'border-orange-500 bg-orange-500/15 text-white'
                    : 'border-white/10 bg-[#131620] text-zinc-400'
                }`}
              >
                <div className="text-sm font-semibold">Халва Рассрочка</div>
                <div className="text-[11px] opacity-75">Из заёмного лимита</div>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-400">Срок рассрочки:</span>
              <div className="flex gap-1.5">
                {(splitProvider === 'yandex_split' ? [2, 4, 6] : [3, 6, 10, 12]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMonthsCount(m)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                      monthsCount === m
                        ? 'accent-gradient-bg text-white'
                        : 'bg-[#131620] text-zinc-400 border border-white/10'
                    }`}
                  >
                    {m} мес
                  </button>
                ))}
              </div>
            </div>

            {splitProvider === 'yandex_split' && (
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={firstPaidNow}
                  onChange={(e) => setFirstPaidNow(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4"
                />
                Первый платёж списан сразу при оформлении
              </label>
            )}

            {schedulePreview.length > 0 && (
              <div className="rounded-2xl bg-[#131620] border border-white/5 p-3 space-y-1.5">
                <div className="text-[11px] font-medium text-zinc-400">
                  График будущих списаний ({schedulePreview.length} платеж.):
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto">
                  {schedulePreview.map((p) => (
                    <div
                      key={p.num}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-black/30 text-xs"
                    >
                      <span className="text-zinc-400">
                        #{p.num} · {p.date}
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          p.paidNow ? 'text-emerald-400 line-through' : 'text-white'
                        }`}
                      >
                        {formatRub(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {mode === 'transfer' ? 'Со счёта' : 'Карта / Счёт'}
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full rounded-xl bg-[#131620] border border-white/10 px-3 py-2.5 text-sm text-white outline-none"
                >
                  {debitAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              {mode === 'transfer' && (
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">На счёт</label>
                  <select
                    value={transferToId}
                    onChange={(e) => setTransferToId(e.target.value)}
                    className="w-full rounded-xl bg-[#131620] border border-white/10 px-3 py-2.5 text-sm text-white outline-none"
                  >
                    {debitAccounts
                      .filter((a) => a.id !== accountId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {mode === 'expense' && selectedAccount?.bank_code === 'halva' && (
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Источник на Халве</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFundsSource('own')}
                      className={`py-2.5 rounded-xl text-xs font-medium border ${
                        fundsSource === 'own'
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                          : 'border-white/10 bg-[#131620] text-zinc-400'
                      }`}
                    >
                      Свои
                    </button>
                    <button
                      type="button"
                      onClick={() => setFundsSource('credit')}
                      className={`py-2.5 rounded-xl text-xs font-medium border ${
                        fundsSource === 'credit'
                          ? 'border-orange-500 bg-orange-500/15 text-orange-300'
                          : 'border-white/10 bg-[#131620] text-zinc-400'
                      }`}
                    >
                      Заёмные
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 4x2 Category Grid (from user's mobile reference) */}
        {mode !== 'transfer' && (
          <div>
            <div className="text-[11px] uppercase tracking-wider text-zinc-400 mb-2">
              Выберите категорию
            </div>
            <div className="grid grid-cols-4 gap-2">
              {visibleCategories.map((cat) => {
                const active = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-2xl border transition-all ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-white'
                        : 'border-white/5 bg-[#131620] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span
                      className="w-8 h-8 rounded-xl flex items-center justify-center"
                      style={{
                        backgroundColor: `${cat.color_hex}22`,
                        color: cat.color_hex,
                      }}
                    >
                      <CategoryIcon name={cat.icon} className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] leading-tight text-center line-clamp-1">
                      {cat.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Merchant + Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            placeholder={mode === 'split' ? 'Что купили в рассрочку?' : 'Магазин или комментарий'}
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
            className="w-full rounded-xl bg-[#131620] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none"
          />
          <input
            type="date"
            value={occurredDate}
            onChange={(e) => setOccurredDate(e.target.value)}
            className="w-full rounded-xl bg-[#131620] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none"
          />
        </div>

        {error && (
          <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3.5 rounded-2xl accent-gradient-bg text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition"
        >
          <Check className="w-4 h-4" />
          {submitting ? 'Сохранение...' : 'Сохранить операцию'}
        </button>
      </form>
    </div>
  );
}
