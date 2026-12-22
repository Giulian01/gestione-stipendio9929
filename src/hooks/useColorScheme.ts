import { useCallback, useEffect, useState } from 'react';

export type ColorSchemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'color-scheme';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readStoredPreference(): ColorSchemePreference {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === 'light' || val === 'dark') return val;
  } catch {
    // ignore
  }
  return 'system';
}

function applySchemeToDom(pref: ColorSchemePreference) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const resolvedDark = pref === 'dark' || (pref === 'system' && getSystemPrefersDark());
  if (meta) {
    meta.content = pref === 'system' ? 'light dark' : pref;
  }
  if (pref === 'system') {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = pref;
  }
  document.documentElement.classList.toggle('dark', resolvedDark);
}

export function useColorScheme() {
  const [preference, setPreferenceState] = useState<ColorSchemePreference>(readStoredPreference);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemPrefersDark);

  const resolvedScheme: 'light' | 'dark' =
    preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;

  useEffect(() => {
    applySchemeToDom(preference);
  }, [preference, systemDark]);

  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onMediaChange = (e: MediaQueryListEvent) => {
      setSystemDark(e.matches);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setPreferenceState(readStoredPreference());
      }
    };
    mql.addEventListener('change', onMediaChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mql.removeEventListener('change', onMediaChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setPreference = useCallback((next: ColorSchemePreference) => {
    try {
      if (next === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // ignore
    }
    setPreferenceState(next);
  }, []);

  // Two-state quick toggle per Modern Web Guidance:
  // Switch to the opposite of currently rendered scheme; if that matches OS, remove stored override.
  const toggleTheme = useCallback(() => {
    const target: 'light' | 'dark' = resolvedScheme === 'dark' ? 'light' : 'dark';
    const sys: 'light' | 'dark' = systemDark ? 'dark' : 'light';
    if (target === sys) {
      setPreference('system');
    } else {
      setPreference(target);
    }
  }, [resolvedScheme, systemDark, setPreference]);

  return {
    preference,
    resolvedScheme,
    systemScheme: systemDark ? ('dark' as const) : ('light' as const),
    setPreference,
    toggleTheme,
  };
}
