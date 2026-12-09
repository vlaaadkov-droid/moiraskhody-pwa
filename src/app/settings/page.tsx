'use client';

import React, { useEffect, useState } from 'react';
import {
  ArchiveRestore,
  Check,
  Download,
  Fingerprint,
  KeyRound,
  MessageSquareText,
  Palette,
  RotateCcw,
  Send,
  Shield,
  Upload,
} from 'lucide-react';
import type { Account, Category, IngestLog } from '@/types/finance';
import { AppShell } from '@/components/layout/AppShell';
import { useAppTheme } from '@/components/theme/ThemeProvider';
import { THEME_OPTIONS } from '@/lib/format';
import { clientStore } from '@/lib/client/store';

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
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [smsSample, setSmsSample] = useState(
    'MIR-4276 19:40 Покупка 1 450.00р ПЯТЕРОЧКА Баланс: 92 800.50р'
  );
  const [smsResult, setSmsResult] = useState<string | null>(null);

  const loadSettings = () => {
    const snap = clientStore.getSnapshot();
    const auth = clientStore.getAuthStatus();
    setAccounts(snap.accounts.filter((a) => !a.is_archived));
    setArchivedAccounts(snap.accounts.filter((a) => Boolean(a.is_archived)));
    setCategories(snap.categories);
    setHasPin(auth.hasPin);
    setWebauthnCount(snap.app_security.webauthn_credentials.length);
    setIngestLogs(snap.ingest_logs.slice(0, 10));
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMessage(null);
    if (!/^\d{4,6}$/.test(newPin.trim())) {
      setPinMessage('PIN должен состоять из 4–6 цифр');
      return;
    }
    clientStore.setupPin(newPin.trim());
    setNewPin('');
    setPinMessage('PIN-код установлен и защищает вход на этом устройстве.');
    await refreshAuth();
    loadSettings();
  };

  const handleDisablePin = async () => {
    clientStore.disablePin();
    setPinMessage('Блокировка PIN-кодом отключена.');
    await refreshAuth();
    loadSettings();
  };

  const handleRegisterBiometrics = async () => {
    setPinMessage(null);
    if (!window.PublicKeyCredential) {
      setPinMessage('WebAuthn поддерживается только на HTTPS или localhost.');
      return;
    }
    try {
      const challengeBytes = crypto.getRandomValues(new Uint8Array(32));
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
      clientStore.registerWebAuthnCredential(cred.id, navigator.platform || 'Устройство');
      setPinMessage('Биометрия (FaceID / отпечаток / Windows Hello) подключена!');
      loadSettings();
    } catch (err) {
      setPinMessage(err instanceof Error ? err.message : 'Регистрация биометрии отменена');
    }
  };

  const handleParseSms = () => {
    const res = clientStore.ingestNotificationText(smsSample, 'manual_paste');
    setSmsResult(
      res.status === 'parsed'
        ? `Операция распознана и добавлена на карту: ${res.account}`
        : res.status === 'duplicate'
          ? 'Такая операция уже есть в базе (дубликат отсечён).'
          : res.message || 'Не удалось распознать сообщение.'
    );
    loadSettings();
  };

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = clientStore.importJsonBackup(text);
    setBackupMessage(
      res.ok ? 'База данных успешно восстановлена из резервной копии!' : res.error || 'Ошибка'
    );
    loadSettings();
  };

  const handleResetClean = () => {
    clientStore.resetToCleanStart();
    setBackupMessage('Демо-операции очищены, балансы обнулены — можно начинать с чистого листа.');
    loadSettings();
  };

  const handleRestoreAccount = (slug: string) => {
    clientStore.updateAccount(slug, { isArchived: false });
    loadSettings();
  };

  const dateStamp = new Date().toISOString().slice(0, 10);

  return (
    <AppShell accounts={accounts} categories={categories} onDataChanged={loadSettings}>
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-bold text-white">Настройки, безопасность и бэкап</h1>
          <p className="text-xs text-zinc-400">
            Автономное хранилище в браузере (0 ₽, без VPN) · Темы, PIN/биометрия и перенос данных между устройствами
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

        {/* Security & Backup */}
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
                Биометрия WebAuthn (FaceID / отпечаток):{' '}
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

          <div className="bento-card p-5 space-y-4 flex flex-col justify-between">
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                <Download className="w-4 h-4 text-sky-400" />
                Резервное копирование и перенос
              </h2>
              <p className="text-xs text-zinc-400">
                Экспортируйте базу в JSON для переноса между iPhone и ПК, или в CSV для Excel.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    clientStore.exportCsvContent(),
                    `moiraskhody-${dateStamp}.csv`,
                    'text/csv;charset=utf-8'
                  )
                }
                className="p-3 rounded-2xl bg-black/30 border border-white/10 hover:border-white/25 transition text-center"
              >
                <div className="text-xs font-semibold text-white">Скачать CSV</div>
                <div className="text-[10px] text-zinc-400 mt-0.5">Для Excel</div>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    clientStore.exportJsonContent(),
                    `moiraskhody-backup-${dateStamp}.json`,
                    'application/json'
                  )
                }
                className="p-3 rounded-2xl bg-black/30 border border-white/10 hover:border-white/25 transition text-center"
              >
                <div className="text-xs font-semibold text-white">Скачать JSON</div>
                <div className="text-[10px] text-zinc-400 mt-0.5">Полный бэкап</div>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
              <label className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 hover:border-white/25 text-xs text-white cursor-pointer flex items-center justify-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                Восстановить из JSON
                <input type="file" accept=".json" className="hidden" onChange={handleRestoreBackup} />
              </label>
              <button
                type="button"
                onClick={handleResetClean}
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 hover:border-rose-500/40 text-xs text-zinc-300 hover:text-rose-300 flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Очистить демо
              </button>
            </div>

            {backupMessage && <div className="text-xs text-emerald-300">{backupMessage}</div>}
          </div>
        </section>

        {/* Archived Cards Restore */}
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

        {/* Quick SMS / Push Text Parser */}
        <section className="bento-card p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-violet-400" />
              Быстрый парсер SMS / Push-уведомлений
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Вставьте скопированное уведомление от Сбера, Альфы, Халвы или Яндекс Пэй — операция и остаток обновятся автоматически
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={smsSample}
              onChange={(e) => setSmsSample(e.target.value)}
              className="flex-1 rounded-xl bg-[#0B0D13] border border-white/10 px-3.5 py-2.5 text-xs font-mono text-white outline-none"
            />
            <button
              type="button"
              onClick={handleParseSms}
              className="px-4 py-2.5 rounded-xl accent-gradient-bg text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Распознать
            </button>
          </div>

          {smsResult && <div className="text-xs text-emerald-300">{smsResult}</div>}

          {ingestLogs.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="text-[11px] font-medium text-zinc-400">История разбора:</div>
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
