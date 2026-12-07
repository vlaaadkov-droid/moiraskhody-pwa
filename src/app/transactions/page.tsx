'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import type { Account, Category, Transaction } from '@/types/finance';
import { AppShell } from '@/components/layout/AppShell';
import { TransactionRow } from '@/components/transactions/TransactionRow';
import { BANK_VISUALS, formatRub, formatShortDate, formatTime, getDayGroupLabel } from '@/lib/format';

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [accountSlug, setAccountSlug] = useState('all');
  const [categoryId, setCategoryId] = useState('all');
  const [fundsSource, setFundsSource] = useState('all');
  const [period, setPeriod] = useState('all');
  const [search, setSearch] = useState('');

  const loadTx = useCallback(async () => {
    const params = new URLSearchParams();
    if (accountSlug !== 'all') params.set('account', accountSlug);
    if (categoryId !== 'all') params.set('categoryId', categoryId);
    if (fundsSource !== 'all') params.set('fundsSource', fundsSource);
    if (period !== 'all') params.set('period', period);
    if (search.trim()) params.set('search', search.trim());

    const res = await fetch(`/api/transactions?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as {
        transactions: Transaction[];
        accounts: Account[];
        categories: Category[];
      };
      setTransactions(json.transactions);
      setAccounts(json.accounts);
      setCategories(json.categories);
    }
  }, [accountSlug, categoryId, fundsSource, period, search]);

  useEffect(() => {
    loadTx();
  }, [loadTx]);

  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const grouped = useMemo(() => {
    const out: { label: string; items: Transaction[] }[] = [];
    for (const tx of transactions) {
      const label = getDayGroupLabel(tx.occurred_at);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(tx);
      else out.push({ label, items: [tx] });
    }
    return out;
  }, [transactions]);

  const handleDelete = async (id: string) => {
    await fetch(`/api/transactions?id=${id}`, { method: 'DELETE' });
    loadTx();
  };

  return (
    <AppShell accounts={accounts} categories={categories} onDataChanged={loadTx}>
      <div className="space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white">Лента операций</h1>
            <p className="text-xs text-zinc-400">
              Найдено: <span className="tabular-nums text-zinc-200">{transactions.length}</span>
            </p>
          </div>
        </header>

        {/* Search & Filters */}
        <div className="bento-card p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по магазину, комментарию, банку..."
              className="w-full rounded-xl bg-[#0B0D13] border border-white/10 pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select
              value={accountSlug}
              onChange={(e) => setAccountSlug(e.target.value)}
              className="rounded-xl bg-[#0B0D13] border border-white/10 px-3 py-2 text-xs text-white outline-none"
            >
              <option value="all">Все карты</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.slug}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="rounded-xl bg-[#0B0D13] border border-white/10 px-3 py-2 text-xs text-white outline-none"
            >
              <option value="all">Все категории</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={fundsSource}
              onChange={(e) => setFundsSource(e.target.value)}
              className="rounded-xl bg-[#0B0D13] border border-white/10 px-3 py-2 text-xs text-white outline-none"
            >
              <option value="all">Свои + Кредитные</option>
              <option value="own">Только свои</option>
              <option value="credit">Только заёмные</option>
            </select>

            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="rounded-xl bg-[#0B0D13] border border-white/10 px-3 py-2 text-xs text-white outline-none"
            >
              <option value="all">За всё время</option>
              <option value="week">За 7 дней</option>
              <option value="month">За 30 дней</option>
              <option value="year">За год</option>
            </select>
          </div>
        </div>

        {/* Desktop Wide Table */}
        <div className="hidden md:block bento-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] border-b border-white/10 text-zinc-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Дата</th>
                  <th className="py-3 px-4 font-medium">Мерчант</th>
                  <th className="py-3 px-4 font-medium">Карта</th>
                  <th className="py-3 px-4 font-medium">Категория</th>
                  <th className="py-3 px-4 font-medium">Средства</th>
                  <th className="py-3 px-4 font-medium text-right">Сумма</th>
                  <th className="py-3 px-4 font-medium text-right">Остаток</th>
                  <th className="py-3 px-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {transactions.map((tx) => {
                  const acc = accMap.get(tx.account_id);
                  const cat = tx.category_id ? catMap.get(tx.category_id) : undefined;
                  const vis = acc ? BANK_VISUALS[acc.bank_code] : null;
                  const isInc = tx.tx_type === 'income';
                  const isTr = tx.tx_type === 'transfer';

                  return (
                    <tr key={tx.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 text-zinc-400 whitespace-nowrap tabular-nums">
                        {formatShortDate(tx.occurred_at)} · {formatTime(tx.occurred_at)}
                      </td>
                      <td className="py-3 px-4 text-white font-medium">{tx.merchant}</td>
                      <td className={`py-3 px-4 ${vis?.textAccent ?? 'text-zinc-300'}`}>
                        {vis?.shortName ?? acc?.name}
                      </td>
                      <td className="py-3 px-4 text-zinc-300">{cat?.name ?? 'Без категории'}</td>
                      <td className="py-3 px-4">
                        {isTr ? (
                          <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 text-[10px]">
                            Перевод
                          </span>
                        ) : tx.funds_source === 'credit' ? (
                          <span className="px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300 text-[10px]">
                            Заёмные
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px]">
                            Свои
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-semibold tabular-nums ${
                          isInc ? 'text-emerald-400' : isTr ? 'text-sky-400' : 'text-white'
                        }`}
                      >
                        {isTr ? formatRub(tx.amount) : formatRub(isInc ? tx.amount : -tx.amount, true)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-zinc-500">
                        {tx.balance_after !== null ? formatRub(tx.balance_after) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(tx.id)}
                          title="Удалить"
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile Day-Grouped Feed */}
        <div className="md:hidden space-y-4">
          {grouped.map((g) => (
            <div key={g.label} className="space-y-2">
              <div className="text-[11px] font-semibold tracking-wider text-zinc-500 px-1">
                {g.label}
              </div>
              <div className="space-y-2">
                {g.items.map((tx) => (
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
        </div>
      </div>
    </AppShell>
  );
}
