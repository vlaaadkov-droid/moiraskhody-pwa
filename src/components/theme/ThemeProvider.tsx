'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { ThemeAccent } from '@/types/finance';
import { clientStore } from '@/lib/client/store';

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

  const refreshAuth = useCallback(async () => {
    const status = clientStore.getAuthStatus();
    setHasPin(status.hasPin);
    const normalized =
      (status.themeAccent as string) === 'amber' ? 'crimson' : status.themeAccent;
    applyAccent(normalized);

    if (status.hasPin && !status.authenticated && !pathname.startsWith('/lock')) {
      router.replace('/lock');
    }
    setAuthReady(true);
  }, [pathname, router]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('moiraskhody_accent');
      if (saved === 'amber') applyAccent('crimson');
      else if (saved && ['emerald', 'violet', 'crimson', 'teal'].includes(saved)) {
        applyAccent(saved as ThemeAccent);
      }
    } catch {
      // ignore
    }

    if ('serviceWorker' in navigator) {
      const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
      navigator.serviceWorker.register(`${base}/sw.js`).catch(() => undefined);
    }

    refreshAuth();
  }, [refreshAuth]);

  const setAccent = async (next: ThemeAccent) => {
    applyAccent(next);
    clientStore.setThemeAccent(next);
  };

  return (
    <ThemeContext.Provider value={{ accent, setAccent, authReady, hasPin, refreshAuth }}>
      {children}
    </ThemeContext.Provider>
  );
}
