'use client';

import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { BankCode } from '@/types/finance';
import { useAppTheme } from '@/components/theme/ThemeProvider';
import {
  BankBrandLogo,
  BankCardArtwork,
  EmvChip,
  getCardRingClass,
  isLightSurfaceCard,
  MirBadge,
} from './BankCardArtwork';

interface AddCardModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

const BANK_OPTIONS: { code: BankCode; label: string; defaultName: string }[] = [
  { code: 'sber', label: 'Сбербанк', defaultName: 'СберКарта' },
  { code: 'alfa', label: 'Альфа-Банк', defaultName: 'Альфа-Карта' },
  { code: 'halva', label: 'Халва', defaultName: 'Халва' },
  { code: 'yandex_pay', label: 'Яндекс Пэй', defaultName: 'Яндекс Пэй' },
  { code: 'yandex_split', label: 'Яндекс Сплит', defaultName: 'Яндекс Сплит' },
];

export function AddCardModal({ open, onClose, onCreated }: AddCardModalProps) {
  const { accent } = useAppTheme();
  const [bankCode, setBankCode] = useState<BankCode>('sber');
  const [name, setName] = useState('Сбер Зарплатная');
  const [last4, setLast4] = useState('');
  const [ownBalance, setOwnBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('150000');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const lightSurface = isLightSurfaceCard(bankCode, accent);
  const ringClass = getCardRingClass(bankCode, accent);

  const handleSelectBank = (code: BankCode) => {
    setBankCode(code);
    const opt = BANK_OPTIONS.find((o) => o.code === code);
    if (opt) setName(opt.defaultName);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Введите название карты');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bankCode,
          name: name.trim(),
          last4: last4.replace(/\D/g, '').slice(-4),
          ownBalance: Number.parseFloat(ownBalance.replace(',', '.')) || 0,
          creditLimitTotal:
            bankCode === 'halva' ? Number.parseFloat(creditLimit.replace(',', '.')) || 0 : 0,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Не удалось добавить карту');

      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка добавления карты');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#0B0D13] border border-white/10 p-5 sm:p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Добавить карту</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/5 text-zinc-400 hover:text-white"
            aria-label="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Stylized Card Preview */}
        <div
          className={`relative overflow-hidden rounded-[22px] border ${ringClass} p-4 min-h-[126px] flex flex-col justify-between shadow-lg`}
        >
          <BankCardArtwork bank={bankCode} accent={accent} />
          <div className="relative z-10 flex items-start justify-between">
            <div>
              <BankBrandLogo bank={bankCode} accent={accent} />
              <div
                className={`text-xs mt-1 font-medium ${
                  lightSurface ? 'text-zinc-800' : 'text-white/80'
                }`}
              >
                {name || 'Новая карта'} {last4 ? `••${last4.slice(-4)}` : ''}
              </div>
            </div>
            {bankCode !== 'yandex_split' && bankCode !== 'halva' && (
              <div className="flex flex-col items-end gap-1">
                <EmvChip dark={bankCode === 'yandex_pay'} />
                <MirBadge lightSurface={lightSurface} />
              </div>
            )}
          </div>
          <div
            className={`relative z-10 text-lg font-bold tabular-nums ${
              lightSurface ? 'text-zinc-950' : 'text-white'
            }`}
          >
            {bankCode === 'yandex_split'
              ? 'Новый сплит-счёт'
              : `${Number.parseFloat(ownBalance || '0').toLocaleString('ru-RU')} ₽`}
          </div>
        </div>

        {/* Bank Selector */}
        <div>
          <label className="block text-[11px] uppercase tracking-wider text-zinc-400 mb-2">
            Выберите банк / сервис
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {BANK_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => handleSelectBank(opt.code)}
                className={`px-3 py-2 rounded-xl border text-xs font-medium transition ${
                  bankCode === opt.code
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-white'
                    : 'border-white/10 bg-[#131620] text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Card Name & Last4 */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="col-span-2">
            <label className="block text-[11px] text-zinc-400 mb-1">Название карты</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Напр. Сбер Зарплатная"
              className="w-full rounded-xl bg-[#131620] border border-white/10 px-3 py-2.5 text-sm text-white outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">4 цифры</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="1234"
              className="w-full rounded-xl bg-[#131620] border border-white/10 px-3 py-2.5 text-sm font-mono text-white outline-none"
            />
          </div>
        </div>

        {/* Initial Balance & Halva Limit */}
        {bankCode !== 'yandex_split' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                Начальный баланс (свои, ₽)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={ownBalance}
                onChange={(e) => setOwnBalance(e.target.value)}
                className="w-full rounded-xl bg-[#131620] border border-white/10 px-3 py-2.5 text-sm tabular-nums text-white outline-none"
              />
            </div>
            {bankCode === 'halva' && (
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Кредитный лимит (₽)
                </label>
                <input
                  type="number"
                  step="100"
                  min="0"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  className="w-full rounded-xl bg-[#131620] border border-white/10 px-3 py-2.5 text-sm tabular-nums text-white outline-none"
                />
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3.5 rounded-2xl accent-gradient-bg text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 transition"
        >
          <Check className="w-4 h-4" />
          {saving ? 'Создаём карту...' : 'Добавить карту'}
        </button>
      </form>
    </div>
  );
}
