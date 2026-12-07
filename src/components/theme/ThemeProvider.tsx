'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { ThemeAccent } from '@/types/finance';

interface ThemeContextValue {
  accent: ThemeAccent;
  setAccent: (accent: ThemeAccent) => Promise<void>;
  authReady: boolean;
  hasPin: boolean;
  refreshAuth: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  accent: 'emerald',
  setAccent: async () => {},
  authReady: false,
  hasPin: false,
  refreshAuth: async () => {},
});

export function useAppTheme() {
  return useContext(ThemeContext);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [accent, setAccentState] = useState<ThemeAccent>('emerald');
  const [authReady, setAuthReady] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  const applyAccent = (next: ThemeAccent) => {
    setAccentState(next);
    document.documentElement.setAttribute('data-accent', next);
    try {
      localStorage.setItem('moiraskhody_accent', next);
    } catch {
      // ignore storage errors
    }
  };

  const refreshAuth = async () => {
    try {
      const res = await fetch('/api/auth/status', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        hasPin: boolean;
        authenticated: boolean;
        themeAccent?: ThemeAccent;
      };
      setHasPin(data.hasPin);
      if (data.themeAccent) {
        const normalized = (data.themeAccent as string) === 'amber' ? 'crimson' : data.themeAccent;
        applyAccent(normalized);
      }
      if (data.hasPin && !data.authenticated && pathname !== '/lock') {
        router.replace('/lock');
      }
    } finally {
      setAuthReady(true);
    }
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem('moiraskhody_accent');
      if (saved === 'amber') {
        applyAccent('crimson');
      } else if (saved && ['emerald', 'violet', 'crimson', 'teal'].includes(saved)) {
        applyAccent(saved as ThemeAccent);
      }
    } catch {
      // ignore
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    refreshAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const setAccent = async (next: ThemeAccent) => {
    applyAccent(next);
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themeAccent: next }),
    }).catch(() => undefined);
  };

  return (
    <ThemeContext.Provider value={{ accent, setAccent, authReady, hasPin, refreshAuth }}>
      {children}
    </ThemeContext.Provider>
  );
}
