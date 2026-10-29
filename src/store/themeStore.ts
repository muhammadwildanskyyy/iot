import { create } from 'zustand';
import { Appearance, ColorSchemeName } from 'react-native';
import { colorScheme } from 'nativewind';
import { DARK_THEME, LIGHT_THEME, ThemeColors, ThemeMode } from '@/constants/theme';

type NullableColorScheme = ColorSchemeName | null | undefined;

interface ThemeStoreState {
  themeMode: ThemeMode;
  systemColorScheme: NullableColorScheme;
  isDark: boolean;
  colors: ThemeColors;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  syncSystemScheme: (scheme: NullableColorScheme) => void;
}

const initialSystemScheme: NullableColorScheme = Appearance.getColorScheme();

function calculateIsDark(mode: ThemeMode, sysScheme?: NullableColorScheme): boolean {
  if (mode === 'system') {
    return sysScheme === 'light' ? false : true;
  }
  return mode === 'dark';
}

const initialMode: ThemeMode = 'dark';
const initialIsDark = calculateIsDark(initialMode, initialSystemScheme);

export const useThemeStore = create<ThemeStoreState>((set, get) => ({
  themeMode: initialMode,
  systemColorScheme: initialSystemScheme,
  isDark: initialIsDark,
  colors: initialIsDark ? DARK_THEME : LIGHT_THEME,

  setThemeMode: (mode: ThemeMode) => {
    const sys = get().systemColorScheme;
    const isDark = calculateIsDark(mode, sys);
    colorScheme.set(isDark ? 'dark' : 'light');
    set({
      themeMode: mode,
      isDark,
      colors: isDark ? DARK_THEME : LIGHT_THEME,
    });
  },

  toggleTheme: () => {
    const currentIsDark = get().isDark;
    const nextMode: ThemeMode = currentIsDark ? 'light' : 'dark';
    const isDark = !currentIsDark;
    colorScheme.set(isDark ? 'dark' : 'light');
    set({
      themeMode: nextMode,
      isDark,
      colors: isDark ? DARK_THEME : LIGHT_THEME,
    });
  },

  syncSystemScheme: (scheme: NullableColorScheme) => {
    const currentMode = get().themeMode;
    const isDark = calculateIsDark(currentMode, scheme);
    colorScheme.set(isDark ? 'dark' : 'light');
    set({
      systemColorScheme: scheme,
      isDark,
      colors: isDark ? DARK_THEME : LIGHT_THEME,
    });
  },
}));

// Listen to OS appearance changes
Appearance.addChangeListener(({ colorScheme: newScheme }) => {
  useThemeStore.getState().syncSystemScheme(newScheme);
});
