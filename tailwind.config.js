/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './src/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // Dark base palette
        background: '#0a0e1a',
        surface: '#111827',
        surfaceAlt: '#1a2236',
        border: '#1e2d45',

        // Brand / Accent
        accent: '#3b82f6',
        accentDark: '#1d4ed8',

        // Status
        online: '#22c55e',
        offline: '#ef4444',
        warning: '#f59e0b',

        // Text
        textPrimary: '#f1f5f9',
        textSecondary: '#94a3b8',
        textMuted: '#475569',

        // Alert
        danger: '#dc2626',
        dangerDark: '#7f1d1d',
        success: '#16a34a',
      },
      fontFamily: {
        sans: ['System'],
      },
      borderRadius: {
        xl: '16px',
        '2xl': '20px',
        '3xl': '28px',
      },
    },
  },
  plugins: [],
};
