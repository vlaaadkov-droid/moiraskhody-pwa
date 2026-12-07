'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import { useAppTheme } from '@/components/theme/ThemeProvider';

export default function LockPage() {
  const router = useRouter();
  const { refreshAuth } = useAppTheme();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [hasWebAuthn, setHasWebAuthn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((data: { hasPin: boolean; authenticated: boolean; hasWebAuthn: boolean }) => {
        setHasWebAuthn(Boolean(data.hasWebAuthn));
        if (!data.hasPin || data.authenticated) {
          router.replace('/');
        }
      })
      .catch(() => undefined);
  }, [router]);

  const submitPin = async (code: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: code }),
      });
      if (!res.ok) {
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
      // Try 4-digit unlock automatically; user can also enter 5-6 via submit if needed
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
      const challengeRes = await fetch('/api/auth/webauthn');
      const challengeData = (await challengeRes.json()) as {
        challenge: string;
        allowCredentials: { id: string; type: 'public-key' }[];
      };

      const challengeBytes = Uint8Array.from(atob(challengeData.challenge.replace(/-/g, '+').replace(/_/g, '/')), (c) =>
        c.charCodeAt(0)
      );

      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: challengeBytes,
          allowCredentials: challengeData.allowCredentials.map((c) => ({
            type: 'public-key',
            id: Uint8Array.from(atob(c.id.replace(/-/g, '+').replace(/_/g, '/')), (ch) =>
              ch.charCodeAt(0)
            ),
          })),
          userVerification: 'preferred',
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!assertion) throw new Error('Вход отменён');

      const verifyRes = await fetch('/api/auth/webauthn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', credentialId: assertion.id }),
      });
      if (!verifyRes.ok) throw new Error('Ключ биометрии не подтверждён');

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

        {/* PIN Dots */}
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

        {/* Numeric Keypad */}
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
