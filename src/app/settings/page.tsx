'use client';

import React, { useEffect, useState } from 'react';
import {
  ArchiveRestore,
  Check,
  Download,
  Fingerprint,
  KeyRound,
  Palette,
  Send,
  Shield,
  Webhook,
} from 'lucide-react';
import type { Account, Category, IngestLog } from '@/types/finance';
import { AppShell } from '@/components/layout/AppShell';
import { useAppTheme } from '@/components/theme/ThemeProvider';
import { THEME_OPTIONS } from '@/lib/format';

export default function SettingsPage() {
  const { accent, setAccent, refreshAuth } = useAppTheme();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [archivedAccounts, setArchivedAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [hasPin, setHasPin] = useState(false);
  const [webauthnCount, setWebauthnCount] = useState(0);
  const [ingestLogs, setIngestLogs] = useState<IngestLog[]>([]);

  const [newPin, setNewPin] = useState('');
  const [pinMessage, setPinMessage] = useState<string | null>(null);
  const [webhookSample, setWebhookSample] = useState(
    'MIR-4276 19:40 Покупка 1 450.00р ПЯТЕРОЧКА Баланс: 92 800.50р'
  );
  const [webhookResult, setWebhookResult] = useState<string | null>(null);

  const loadSettings = async () => {
    const [txRes, setRes] = await Promise.all([
      fetch('/api/transactions'),
      fetch('/api/settings', { cache: 'no-store' }),
    ]);
    if (txRes.ok) {
      const txJson = (await txRes.json()) as { accounts: Account[]; categories: Category[] };
      setAccounts(txJson.accounts);
      setCategories(txJson.categories);
    }
    if (setRes.ok) {
      const sJson = (await setRes.json()) as {
        hasPin: boolean;
        webauthnCount: number;
        ingestLogs: IngestLog[];
        archivedAccounts?: Account[];
      };
      setHasPin(sJson.hasPin);
      setWebauthnCount(sJson.webauthnCount);
      setIngestLogs(sJson.ingestLogs);
      setArchivedAccounts(sJson.archivedAccounts ?? []);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMessage(null);
    const res = await fetch('/api/auth/setup-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: newPin }),
    });
    const d = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      setPinMessage(d.error || 'Ошибка настройки PIN');
      return;
    }
    setNewPin('');
    setPinMessage('PIN-код успешно установлен и защищает вход.');
    await refreshAuth();
    loadSettings();
  };

  const handleDisablePin = async () => {
    await fetch('/api/auth/setup-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ disable: true }),
    });
    setPinMessage('Блокировка PIN-кодом отключена.');
    await refreshAuth();
    loadSettings();
  };

  const handleRegisterBiometrics = async () => {
    setPinMessage(null);
    if (!window.PublicKeyCredential) {
      setPinMessage('WebAuthn не поддерживается в этом браузере или на HTTP без localhost.');
      return;
    }
    try {
      const chRes = await fetch('/api/auth/webauthn');
      const ch = (await chRes.json()) as { challenge: string };
      const challengeBytes = Uint8Array.from(
        atob(ch.challenge.replace(/-/g, '+').replace(/_/g, '/')),
        (c) => c.charCodeAt(0)
      );

      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge: challengeBytes,
          rp: { name: 'МоиРасходы PWA' },
          user: {
            id: new Uint8Array([1, 2, 3, 4]),
            name: 'owner@moiraskhody.local',
            displayName: 'Владелец',
          },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
          authenticatorSelection: { userVerification: 'preferred' },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!cred) return;
      const regRes = await fetch('/api/auth/webauthn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'register',
          credentialId: cred.id,
          deviceName: navigator.platform || 'Устройство',
        }),
      });
      if (regRes.ok) {
        setPinMessage('Биометрия (Passkey / Windows Hello / FaceID) подключена!');
        loadSettings();
      }
    } catch (err) {
      setPinMessage(err instanceof Error ? err.message : 'Регистрация биометрии отменена');
    }
  };

  const handleTestWebhook = async () => {
    setWebhookResult(null);
    const res = await fetch('/api/ingest', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-ui-test': '1',
      },
      body: JSON.stringify({
        text: webhookSample,
        source_channel: 'ui_tester',
      }),
    });
    const data = await res.json();
    setWebhookResult(JSON.stringify(data, null, 2));
    loadSettings();
  };

  const handleRestoreAccount = async (slug: string) => {
    await fetch(`/api/accounts/${slug}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isArchived: false }),
    });
    loadSettings();
  };

  return (
    <AppShell accounts={accounts} categories={categories} onDataChanged={loadSettings}>
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-bold text-white">Настройки, безопасность и вебхук</h1>
          <p className="text-xs text-zinc-400">
            Персонализация Neo-Bento, защита PIN/биометрией, авто-приём пушей и резервное копирование
          </p>
        </header>

        {/* Live 4-Accent Theme Picker */}
        <section className="bento-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-base font-semibold text-white">Индивидуальный цветовой акцент</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {THEME_OPTIONS.map((opt) => {
              const active = accent === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccent(opt.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    active
                      ? 'border-white/40 bg-white/[0.06]'
                      : 'border-white/10 bg-black/25 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="w-7 h-7 rounded-xl"
                      style={{
                        background: `linear-gradient(135deg, ${opt.primary}, ${opt.secondary})`,
                      }}
                    />
                    {active && <Check className="w-4 h-4 text-white" />}
                  </div>
                  <div className="text-sm font-semibold text-white mt-2.5">{opt.name}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Security: PIN & WebAuthn */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bento-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400" />
                Блокировка PIN и биометрия
              </h2>
              <span
                className={`text-[11px] px-2.5 py-0.5 rounded-full ${
                  hasPin ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {hasPin ? 'PIN активен' : 'Без PIN'}
              </span>
            </div>

            <form onSubmit={handleSavePin} className="flex gap-2">
              <div className="relative flex-1">
                <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Новый PIN (4–6 цифр)"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  className="w-full rounded-xl bg-[#0B0D13] border border-white/10 pl-9 pr-3 py-2.5 text-sm text-white outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl accent-gradient-bg text-white text-xs font-semibold"
              >
                Сохранить
              </button>
              {hasPin && (
                <button
                  type="button"
                  onClick={handleDisablePin}
                  className="px-3 py-2.5 rounded-xl bg-white/5 text-xs text-zinc-300 hover:text-white"
                >
                  Снять
                </button>
              )}
            </form>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <div className="text-xs text-zinc-400">
                Биометрия WebAuthn (FaceID / Windows Hello):{' '}
                <span className="text-white font-medium">{webauthnCount} устр.</span>
              </div>
              <button
                type="button"
                onClick={handleRegisterBiometrics}
                className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-white hover:bg-white/10 flex items-center gap-1.5"
              >
                <Fingerprint className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                Подключить
              </button>
            </div>

            {pinMessage && <div className="text-xs text-emerald-300">{pinMessage}</div>}
          </div>

          {/* Export / Backup */}
          <div className="bento-card p-5 space-y-4 flex flex-col justify-between">
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <Download className="w-4 h-4 text-sky-400" />
                Резервное копирование базы
              </h2>
              <p className="text-xs text-zinc-400">
                Полная выгрузка всех транзакций, балансов карт и графиков рассрочек в один клик.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <a
                href="/api/export?format=csv"
                className="p-4 rounded-2xl bg-black/30 border border-white/10 hover:border-white/25 transition text-center space-y-1"
              >
                <div className="text-sm font-semibold text-white">Экспорт в CSV</div>
                <div className="text-[11px] text-zinc-400">Для Excel и Google Таблиц</div>
              </a>
              <a
                href="/api/export?format=json"
                className="p-4 rounded-2xl bg-black/30 border border-white/10 hover:border-white/25 transition text-center space-y-1"
              >
                <div className="text-sm font-semibold text-white">Экспорт в JSON</div>
                <div className="text-[11px] text-zinc-400">Полный бэкап всей БД</div>
              </a>
            </div>
          </div>
        </section>

        {/* Archived Cards Restore Section */}
        {archivedAccounts.length > 0 && (
          <section className="bento-card p-5 space-y-3">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <ArchiveRestore className="w-4 h-4 text-amber-400" />
              Архивные карты ({archivedAccounts.length})
            </h2>
            <p className="text-xs text-zinc-400">
              Удалённые карты скрыты с главного экрана, но вся история операций сохранена.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {archivedAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-black/30 border border-white/10"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{acc.name}</div>
                    <div className="text-[11px] text-zinc-400">
                      {acc.last4 ? `••${acc.last4}` : acc.bank_code}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreAccount(acc.slug)}
                    className="px-3 py-1.5 rounded-xl accent-gradient-bg text-white text-xs font-medium shrink-0"
                  >
                    Восстановить
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Webhook POST /api/ingest & Live Tester */}
        <section className="bento-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <Webhook className="w-4 h-4 text-violet-400" />
                Универсальный вебхук POST /api/ingest
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Для Android-перехватчиков пушей (MacroDroid/Tasker), Быстрых команд iOS и Telegram-бота
              </p>
            </div>
            <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 text-zinc-300">
              Authorization: Bearer &lt;INGEST_API_TOKEN&gt;
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={webhookSample}
              onChange={(e) => setWebhookSample(e.target.value)}
              className="flex-1 rounded-xl bg-[#0B0D13] border border-white/10 px-3.5 py-2.5 text-xs font-mono text-white outline-none"
            />
            <button
              type="button"
              onClick={handleTestWebhook}
              className="px-4 py-2.5 rounded-xl accent-gradient-bg text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Тестировать парсер
            </button>
          </div>

          {webhookResult && (
            <pre className="p-3 rounded-xl bg-black/50 border border-white/10 text-[11px] text-emerald-300 overflow-x-auto">
              {webhookResult}
            </pre>
          )}

          {ingestLogs.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="text-[11px] font-medium text-zinc-400">Последние входящие пуши:</div>
              {ingestLogs.slice(0, 5).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 text-[11px] p-2 rounded-xl bg-black/25"
                >
                  <span className="text-zinc-300 truncate font-mono">{log.raw_text}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full shrink-0 ${
                      log.status === 'parsed'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : log.status === 'duplicate'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {log.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
