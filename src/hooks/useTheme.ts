import { useEffect } from 'react';
import type { ThemePreference } from '../types/nfz';
import { useLocalStorage } from './useLocalStorage';

export function useTheme() {
  const [preference, setPreference] = useLocalStorage<ThemePreference>('nfz_theme', 'system');

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved =
        preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
      document.documentElement.setAttribute('data-theme', resolved);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute('content', resolved === 'dark' ? '#0B1120' : '#0B63CE');
      }
    };

    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [preference]);

  const cycleTheme = () => {
    setPreference((prev) => {
      if (prev === 'system') return 'light';
      if (prev === 'light') return 'dark';
      return 'system';
    });
  };

  return { preference, setPreference, cycleTheme };
}
