export type ThemeMode = 'dark' | 'light' | 'system';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderLight: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentDark: string;
  accentLight: string;
  tabBar: string;
  tabBarBorder: string;
  tabBarInactive: string;
  danger: string;
  dangerDark: string;
  dangerLight: string;
  warning: string;
  warningLight: string;
  success: string;
  successLight: string;
  cardShadow: string;
}

export const DARK_THEME: ThemeColors = {
  background: '#0a0e1a',
  surface: '#111827',
  surfaceAlt: '#1a2236',
  border: '#1e2d45',
  borderLight: '#24344d',
  textPrimary: '#f8fafc',
  textSecondary: '#94a3b8',
  textMuted: '#64748b',
  accent: '#3b82f6',
  accentDark: '#1d4ed8',
  accentLight: 'rgba(59, 130, 246, 0.18)',
  tabBar: '#0d1322',
  tabBarBorder: '#1e2d45',
  tabBarInactive: '#64748b',
  danger: '#dc2626',
  dangerDark: '#7f1d1d',
  dangerLight: 'rgba(220, 38, 38, 0.2)',
  warning: '#f59e0b',
  warningLight: 'rgba(245, 158, 11, 0.2)',
  success: '#22c55e',
  successLight: 'rgba(34, 197, 94, 0.2)',
  cardShadow: 'rgba(0, 0, 0, 0.5)',
};

export const LIGHT_THEME: ThemeColors = {
  background: '#f1f5f9',
  surface: '#ffffff',
  surfaceAlt: '#f8fafc',
  border: '#cbd5e1',
  borderLight: '#e2e8f0',
  textPrimary: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#64748b',
  accent: '#2563eb',
  accentDark: '#1d4ed8',
  accentLight: 'rgba(37, 99, 235, 0.12)',
  tabBar: '#ffffff',
  tabBarBorder: '#e2e8f0',
  tabBarInactive: '#94a3b8',
  danger: '#dc2626',
  dangerDark: '#b91c1c',
  dangerLight: 'rgba(220, 38, 38, 0.12)',
  warning: '#d97706',
  warningLight: 'rgba(217, 119, 6, 0.12)',
  success: '#16a34a',
  successLight: 'rgba(22, 163, 74, 0.12)',
  cardShadow: 'rgba(0, 0, 0, 0.08)',
};
