/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        navy: {
          DEFAULT: '#101827',
          50: '#f1f5f9',
          100: '#e2e8f0',
          700: '#1f293d',
          800: '#162033',
          900: '#101827',
          950: '#0b111d',
        },
        brand: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          300: '#5eead4',
          400: '#2dd4bf',
          500: '#14B8A6',
          600: '#0d9488',
          700: '#0f766e',
        },
        accent: {
          400: '#a78bfa',
          500: '#8B5CF6',
          600: '#7c3aed',
        },
        highlight: {
          400: '#fbbf24',
          500: '#F59E0B',
          600: '#d97706',
        },
        ft: {
          bg: 'var(--ft-bg)',
          surface: 'var(--ft-surface)',
          elevated: 'var(--ft-surface-elevated)',
          muted: 'var(--ft-surface-muted)',
          border: 'var(--ft-border)',
          text: 'var(--ft-text)',
          subtext: 'var(--ft-text-secondary)',
          dim: 'var(--ft-text-muted)',
        },
        emeraldCustom: {
          500: '#10b981',
          600: '#059669',
        }
      },
      boxShadow: {
        'ft-sm': '0 1px 2px 0 var(--ft-shadow-color)',
        'ft-md': '0 4px 16px -4px var(--ft-shadow-color)',
        'ft-lg': '0 12px 32px -8px var(--ft-shadow-color)',
      }
    },
  },
  plugins: [],
}
