'use client';

import Link from 'next/link';
import type { Account } from '@/types/finance';
import { BANK_VISUALS, formatRub } from '@/lib/format';
import { useAppTheme } from '@/components/theme/ThemeProvider';
import {
  BankBrandLogo,
  BankCardArtwork,
  EmvChip,
  getCardRingClass,
  isLightSurfaceCard,
  MirBadge,
  SplitZeroPill,
} from './BankCardArtwork';

interface BankMiniCardProps {
  account: Account;
  splitDebt?: number;
  nextPaymentLabel?: string | null;
}

export function BankMiniCard({ account, splitDebt = 0, nextPaymentLabel }: BankMiniCardProps) {
  const { accent } = useAppTheme();
  const bankCode = account.bank_code;
  const vis = BANK_VISUALS[bankCode];
  const lightSurface = isLightSurfaceCard(bankCode, accent);
  const ringClass = getCardRingClass(bankCode, accent);
  const subtitleLabel = account.name !== vis.shortName ? account.name : vis.subtitle;

  const availableCredit = Math.max(0, account.credit_limit_total - account.credit_limit_used);
  const creditRatio =
    account.credit_limit_total > 0
      ? Math.min(100, Math.round((availableCredit / account.credit_limit_total) * 100))
      : 0;

  const primaryText = lightSurface ? 'text-zinc-950' : 'text-white';
  const secondaryText = lightSurface ? 'text-zinc-700' : 'text-white/75';

  return (
    <Link
      href={`/account?slug=${encodeURIComponent(account.slug)}`}
      className={`group relative overflow-hidden flex flex-col justify-between min-w-[238px] sm:min-w-0 min-h-[162px] rounded-[22px] border ${ringClass} p-3.5 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-white/50`}
    >
      <BankCardArtwork bank={bankCode} accent={accent} />

      {/* Top Brand Header + Chip & MIR */}
      <div className="relative z-10 flex items-start justify-between gap-1.5">
        <div className="min-w-0">
          <BankBrandLogo bank={bankCode} accent={accent} />
          <div className="flex items-center gap-1 mt-1">
            <span className={`text-[11px] truncate ${secondaryText}`}>{subtitleLabel}</span>
            {account.last4 ? (
              <span className={`text-[10px] font-mono ${secondaryText}`}>••{account.last4}</span>
            ) : null}
          </div>
        </div>

        {account.account_type !== 'bnpl' && bankCode !== 'halva' && (
          <div className="flex flex-col items-end gap-1 shrink-0">
            <EmvChip dark={bankCode === 'yandex_pay'} />
            <MirBadge lightSurface={lightSurface} />
          </div>
        )}
      </div>

      {/* Bottom Balance / Dual-Pocket / Split Debt */}
      <div className="relative z-10 mt-3">
        {account.account_type === 'hybrid' ? (
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className={`text-[11px] ${secondaryText}`}>Свои:</span>
              <span className={`text-sm font-bold tabular-nums whitespace-nowrap ${primaryText}`}>
                {formatRub(account.own_balance)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className={`text-[11px] ${secondaryText}`}>Лимит:</span>
              <span
                className={`text-xs font-bold tabular-nums whitespace-nowrap ${
                  lightSurface
                    ? 'text-pink-700'
                    : accent === 'violet'
                      ? 'text-white'
                      : 'text-pink-300'
                }`}
              >
                {formatRub(availableCredit)}
              </span>
            </div>
            <div
              className={`h-1.5 w-full rounded-full overflow-hidden ${
                lightSurface ? 'bg-black/15' : 'bg-white/20'
              }`}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FF1F7A] to-[#FF7A59] transition-all"
                style={{ width: `${creditRatio}%` }}
              />
            </div>
          </div>
        ) : account.account_type === 'bnpl' ? (
          <div className="space-y-2">
            <div>
              <div className={`text-[11px] ${secondaryText}`}>Остаток по сплитам</div>
              <div className={`text-lg font-bold tabular-nums whitespace-nowrap ${primaryText}`}>
                {formatRub(splitDebt)}
              </div>
            </div>
            <SplitZeroPill label={nextPaymentLabel} accent={accent} />
          </div>
        ) : (
          <div>
            <div className={`text-[11px] ${secondaryText}`}>Баланс</div>
            <div
              className={`text-[17px] font-bold tabular-nums whitespace-nowrap mt-0.5 ${primaryText}`}
            >
              {formatRub(account.own_balance)}
            </div>
          </div>
        )}
      </div>
    </Link>
  );
}
