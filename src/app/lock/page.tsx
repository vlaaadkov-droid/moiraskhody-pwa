'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import { useAppTheme } from '@/components/theme/ThemeProvider';
import { clientStore } from '@/lib/client/store';

export default function LockPage() {
  const router = useRouter();
  const { refreshAuth } = useAppTheme();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [hasWebAuthn, setHasWebAuthn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const status = clientStore.getAuthStatus();
    setHasWebAuthn(status.hasWebAuthn);
    if (!status.hasPin || status.authenticated) {
      router.replace('/');
    }
  }, [router]);

  const submitPin = async (code: string) => {
    setBusy(true);
    setError(null);
    try {
      const ok = clientStore.verifyPin(code);
      if (!ok) {
        setError('Неверный PIN-код');
        setPin('');
        return;
      }
      await refreshAuth();
      router.replace('/');
    } finally {
      setBusy(false);
    }
  };

  const handleDigit = (d: string) => {
    if (busy || pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    setError(null);
    if (next.length === 4) {
      submitPin(next);
    }
  };

  const handleBiometric = async () => {
    if (!window.PublicKeyCredential) {
      setError('Биометрия WebAuthn не поддерживается этим браузером');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const snap = clientStore.getSnapshot();
      const challengeBytes = crypto.getRandomValues(new Uint8Array(32));

      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: challengeBytes,
          allowCredentials: snap.app_security.webauthn_credentials.map((c) => ({
            type: 'public-key',
            id: Uint8Array.from(atob(c.id.replace(/-/g, '+').replace(/_/g, '/')), (ch) =>
              ch.charCodeAt(0)
            ),
          })),
          userVerification: 'preferred',
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!assertion || !clientStore.verifyWebAuthnCredential(assertion.id)) {
        throw new Error('Ключ биометрии не подтверждён');
      }

      await refreshAuth();
      router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка биометрии');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07080D] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-xs space-y-8 text-center">
        <div className="space-y-2">
          <div className="mx-auto w-14 h-14 rounded-2xl accent-gradient-bg flex items-center justify-center text-white">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-white">МоиРасходы</h1>
          <p className="text-xs text-zinc-400">Введите PIN-код для доступа к финансам</p>
        </div>

        <div className="flex items-center justify-center gap-3.5">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`w-3.5 h-3.5 rounded-full transition-all ${
                i < pin.length ? 'bg-[var(--accent-primary)] scale-110' : 'bg-white/15'
              }`}
            />
          ))}
        </div>

        {error && <div className="text-xs text-rose-400">{error}</div>}

        <div className="grid grid-cols-3 gap-3">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="h-14 rounded-2xl bg-[#12141C] border border-white/10 text-xl font-semibold tabular-nums text-white hover:bg-white/10 active:scale-95 transition"
            >
              {d}
            </button>
          ))}

          <button
            type="button"
            onClick={handleBiometric}
            disabled={!hasWebAuthn || busy}
            title="Вход по биометрии"
            className="h-14 rounded-2xl bg-[#12141C] border border-white/10 flex items-center justify-center text-[var(--accent-primary)] disabled:opacity-30 hover:bg-white/10 transition"
          >
            <Fingerprint className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-14 rounded-2xl bg-[#12141C] border border-white/10 text-xl font-semibold tabular-nums text-white hover:bg-white/10 active:scale-95 transition"
          >
            0
          </button>

          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            aria-label="Удалить"
            className="h-14 rounded-2xl bg-[#12141C] border border-white/10 flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
