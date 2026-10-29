import { useThemeStore } from '@/store/themeStore';
import type { ThemeColors, ThemeMode } from '@/constants/theme';

export interface ThemeHook {
  isDark: boolean;
  themeMode: ThemeMode;
  colors: ThemeColors;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
}

export function useTheme(): ThemeHook {
  const isDark = useThemeStore((s) => s.isDark);
  const themeMode = useThemeStore((s) => s.themeMode);
  const colors = useThemeStore((s) => s.colors);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const setThemeMode = useThemeStore((s) => s.setThemeMode);

  return {
    isDark,
    themeMode,
    colors,
    toggleTheme,
    setThemeMode,
  };
}
