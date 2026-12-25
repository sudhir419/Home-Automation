// ============================================================
// THEME HOOK — Synchronous resolved theme + OS listener
// ============================================================
import { useEffect, useState } from 'react';
import { useAppStore } from '../store/appStore';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function useTheme() {
  const theme = useAppStore((s) => s.preferences.theme);
  const setPreference = useAppStore((s) => s.setPreference);
  const [systemDark, setSystemDark] = useState<boolean>(getSystemPrefersDark);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isDark = theme === 'system' ? systemDark : theme === 'dark';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  const toggle = () => {
    setPreference('theme', isDark ? 'light' : 'dark');
  };

  return {
    theme,
    setTheme: (t: 'light' | 'dark' | 'system') => setPreference('theme', t),
    toggle,
    isDark,
  };
}
