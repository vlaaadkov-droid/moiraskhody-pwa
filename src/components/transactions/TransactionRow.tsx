'use client';

import type { Account, Category, Transaction } from '@/types/finance';
import { CategoryIcon } from '@/components/icons/CategoryIcon';
import { BANK_VISUALS, formatRub, formatTime } from '@/lib/format';

export function TransactionRow({
  tx,
  account,
  targetAccount,
  category,
}: {
  tx: Transaction;
  account?: Account;
  targetAccount?: Account;
  category?: Category;
}) {
  const bankVis = account ? BANK_VISUALS[account.bank_code] : null;
  const isIncome = tx.tx_type === 'income';
  const isTransfer = tx.tx_type === 'transfer';

  const signedAmount = isIncome ? tx.amount : isTransfer ? tx.amount : -tx.amount;
  const amountColor = isIncome
    ? 'text-emerald-400'
    : isTransfer
      ? 'text-sky-400'
      : 'text-white';

  return (
    <div className="flex items-center justify-between gap-3 py-3 px-3.5 rounded-2xl bg-[#12141C]/80 border border-white/5 hover:border-white/10 transition">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: category ? `${category.color_hex}20` : 'rgba(148,163,184,0.14)',
            color: category?.color_hex || '#94A3B8',
          }}
        >
          <CategoryIcon name={category?.icon} className="w-5 h-5" />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-white truncate">{tx.merchant}</span>
            {tx.funds_source === 'credit' && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-orange-500/20 text-orange-300 shrink-0">
                Кредит
              </span>
            )}
            {isTransfer && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-sky-500/20 text-sky-300 shrink-0">
                Перевод
              </span>
            )}
            {tx.needs_review && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-amber-500/20 text-amber-300 shrink-0">
                На разбор
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 truncate mt-0.5">
            <span>{formatTime(tx.occurred_at)}</span>
            <span>·</span>
            <span className={bankVis?.textAccent}>{account?.name ?? bankVis?.shortName}</span>
            {targetAccount && (
              <span>→ {targetAccount.name ?? BANK_VISUALS[targetAccount.bank_code]?.shortName}</span>
            )}
            {category && (
              <>
                <span>·</span>
                <span className="truncate">{category.name}</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="text-right shrink-0">
        <div className={`text-sm font-semibold tabular-nums ${amountColor}`}>
          {isTransfer ? formatRub(tx.amount) : formatRub(signedAmount, true)}
        </div>
        {tx.balance_after !== null && (
          <div className="text-[10px] tabular-nums text-zinc-500">
            ост. {formatRub(tx.balance_after)}
          </div>
        )}
      </div>
    </div>
  );
}
