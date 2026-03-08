import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'light' | 'dark';

type ThemeState = {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
};

const THEME_STORAGE_KEY = 'medpredict.ui.theme.v1';

function prefersDarkMode() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readThemeFromStorage(): ThemeMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state?: { theme?: ThemeMode } };
    if (parsed?.state?.theme === 'dark' || parsed?.state?.theme === 'light') {
      return parsed.state.theme;
    }
  } catch {
    // ignore malformed storage and fallback below
  }
  return null;
}

export function applyThemeClass(theme: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('theme-dark', theme === 'dark');
  root.setAttribute('data-theme', theme);
}

export function initializeTheme() {
  const saved = readThemeFromStorage();
  const resolved: ThemeMode = saved || (prefersDarkMode() ? 'dark' : 'light');
  applyThemeClass(resolved);
  return resolved;
}

const initialTheme: ThemeMode = initializeTheme();

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: initialTheme,
      setTheme: (theme) => {
        applyThemeClass(theme);
        set({ theme });
      },
      toggleTheme: () =>
        set((state) => {
          const next: ThemeMode = state.theme === 'dark' ? 'light' : 'dark';
          applyThemeClass(next);
          return { theme: next };
        }),
    }),
    {
      name: THEME_STORAGE_KEY,
      partialize: (state) => ({ theme: state.theme }),
    },
  ),
);
