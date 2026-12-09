'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeftRight,
  BarChart3,
  FileUp,
  Home,
  Lock,
  Plus,
  Settings,
  WalletCards,
} from 'lucide-react';
import type { Account, Category } from '@/types/finance';
import { AddCardModal } from '@/components/accounts/AddCardModal';
import { QuickEntryModal } from '@/components/transactions/QuickEntryModal';
import { useAppTheme } from '@/components/theme/ThemeProvider';
import { clientStore } from '@/lib/client/store';

interface AppShellProps {
  children: React.ReactNode;
  accounts: Account[];
  categories: Category[];
  defaultAccountId?: string;
  onDataChanged?: () => void;
}

const NAV_ITEMS = [
  { href: '/', label: 'Обзор', icon: Home },
  { href: '/transactions', label: 'Лента', icon: ArrowLeftRight },
  { href: '/analytics', label: 'Графики', icon: BarChart3 },
  { href: '/import', label: 'Импорт', icon: FileUp },
  { href: '/settings', label: 'Настройки', icon: Settings },
];

export function AppShell({
  children,
  accounts,
  categories,
  defaultAccountId,
  onDataChanged,
}: AppShellProps) {
  const pathname = usePathname();
  const [quickOpen, setQuickOpen] = useState(false);
  const [addCardOpen, setAddCardOpen] = useState(false);
  const { hasPin } = useAppTheme();

  const handleLock = () => {
    clientStore.lockApp();
    window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/lock/`;
  };

  return (
    <div className="min-h-screen bg-[#07080D] text-[#F4F6FB] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-white/10 bg-[#0A0C12] p-5 justify-between sticky top-0 h-screen">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl accent-gradient-bg flex items-center justify-center text-white font-bold">
                ₽
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight text-white">МоиРасходы</div>
                <div className="text-[11px] text-zinc-400">Neo-Bento PWA</div>
              </div>
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setQuickOpen(true)}
            className="w-full py-2.5 px-4 rounded-2xl accent-gradient-bg text-white text-sm font-semibold flex items-center justify-center gap-2 hover:brightness-110 transition"
          >
            <Plus className="w-4 h-4" />
            Новая операция
          </button>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                    active
                      ? 'bg-[var(--accent-soft)] text-white border border-[var(--accent-primary)]/40'
                      : 'text-zinc-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4" style={active ? { color: 'var(--accent-primary)' } : undefined} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* 5+ Bank Quick Links + Add Card */}
          <div className="pt-4 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between px-2">
              <div className="text-[11px] uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <WalletCards className="w-3.5 h-3.5" /> Мои карты
              </div>
              <button
                type="button"
                onClick={() => setAddCardOpen(true)}
                className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
              >
                + Добавить
              </button>
            </div>
            <div className="space-y-1 max-h-48 overflow-y-auto no-scrollbar">
              {accounts.map((acc) => {
                const active = pathname.startsWith('/account');
                return (
                  <Link
                    key={acc.id}
                    href={`/account?slug=${encodeURIComponent(acc.slug)}`}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs transition ${
                      active
                        ? 'bg-white/10 text-white font-medium'
                        : 'text-zinc-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: acc.color_hex }}
                      />
                      <span className="truncate">{acc.name}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {hasPin && (
          <button
            type="button"
            onClick={handleLock}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs text-zinc-400 hover:text-white hover:bg-white/5 transition"
          >
            <Lock className="w-4 h-4" />
            Заблокировать экран
          </button>
        )}
      </aside>

      {/* Main Scrollable Content */}
      <main className="flex-1 min-w-0 pb-28 lg:pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">{children}</div>
      </main>

      {/* Mobile Floating Pill Bottom Navigation (One-Handed PWA UX) */}
      <div className="lg:hidden fixed bottom-3 inset-x-3 z-40">
        <nav className="mx-auto max-w-md rounded-[26px] bg-[#11131C]/95 backdrop-blur-xl border border-white/10 px-3 py-2 shadow-2xl flex items-center justify-between">
          <Link
            href="/"
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] ${
              pathname === '/' ? 'text-white font-semibold' : 'text-zinc-400'
            }`}
          >
            <Home
              className="w-5 h-5"
              style={pathname === '/' ? { color: 'var(--accent-primary)' } : undefined}
            />
            Обзор
          </Link>

          <Link
            href="/transactions"
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] ${
              pathname === '/transactions' ? 'text-white font-semibold' : 'text-zinc-400'
            }`}
          >
            <ArrowLeftRight
              className="w-5 h-5"
              style={pathname === '/transactions' ? { color: 'var(--accent-primary)' } : undefined}
            />
            Лента
          </Link>

          <button
            type="button"
            onClick={() => setQuickOpen(true)}
            aria-label="Добавить операцию"
            className="-mt-6 w-13 h-13 rounded-2xl accent-gradient-bg text-white flex items-center justify-center shadow-lg border-4 border-[#07080D]"
          >
            <Plus className="w-6 h-6" />
          </button>

          <Link
            href="/analytics"
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] ${
              pathname === '/analytics' ? 'text-white font-semibold' : 'text-zinc-400'
            }`}
          >
            <BarChart3
              className="w-5 h-5"
              style={pathname === '/analytics' ? { color: 'var(--accent-primary)' } : undefined}
            />
            Графики
          </Link>

          <Link
            href="/settings"
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl text-[10px] ${
              pathname === '/settings' ? 'text-white font-semibold' : 'text-zinc-400'
            }`}
          >
            <Settings
              className="w-5 h-5"
              style={pathname === '/settings' ? { color: 'var(--accent-primary)' } : undefined}
            />
            Ещё
          </Link>
        </nav>
      </div>

      <QuickEntryModal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        accounts={accounts}
        categories={categories}
        defaultAccountId={defaultAccountId}
        onCreated={() => onDataChanged?.()}
      />

      <AddCardModal
        open={addCardOpen}
        onClose={() => setAddCardOpen(false)}
        onCreated={() => onDataChanged?.()}
      />
    </div>
  );
}
