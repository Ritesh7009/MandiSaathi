import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('tailwindcss').Config} */
const indicStack = [
  '"Noto Sans Devanagari"',
  '"Noto Sans Gurmukhi"',
  '"Noto Sans Gujarati"',
  '"Noto Sans Bengali"',
  '"Noto Sans Telugu"',
  '"Noto Sans Tamil"',
  '"Noto Sans Kannada"',
  '"Noto Sans Malayalam"',
  '-apple-system',
  'BlinkMacSystemFont',
  'sans-serif',
];

export default {
  darkMode: 'class',
  content: [
    path.join(__dirname, 'index.html'),
    path.join(__dirname, 'src/**/*.{js,ts,jsx,tsx}'),
  ],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--ms-canvas-rgb) / <alpha-value>)',
        surface: {
          DEFAULT: 'rgb(var(--ms-surface-rgb) / <alpha-value>)',
          subtle: 'rgb(var(--ms-surface-subtle-rgb) / <alpha-value>)',
          elevated: 'rgb(var(--ms-surface-elevated-rgb) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'rgb(var(--ms-text-rgb) / <alpha-value>)',
          muted: 'rgb(var(--ms-text-muted-rgb) / <alpha-value>)',
          subtle: 'rgb(var(--ms-text-subtle-rgb) / <alpha-value>)',
        },
        line: {
          DEFAULT: 'var(--ms-border)',
          strong: 'var(--ms-border-strong)',
        },
        canopy: {
          DEFAULT: 'rgb(var(--ms-emerald-rgb) / <alpha-value>)',
          bright: 'rgb(var(--ms-emerald-bright-rgb) / <alpha-value>)',
          soft: 'rgb(var(--ms-emerald-soft-rgb) / <alpha-value>)',
          deep: '#0F3F22',
        },
        saffron: {
          DEFAULT: 'rgb(var(--ms-saffron-rgb) / <alpha-value>)',
          soft: 'rgb(var(--ms-saffron-soft-rgb) / <alpha-value>)',
          ink: 'rgb(var(--ms-saffron-ink-rgb) / <alpha-value>)',
          text: 'rgb(var(--ms-saffron-text-rgb) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'rgb(var(--ms-danger-rgb) / <alpha-value>)',
          soft: 'rgb(var(--ms-danger-soft-rgb) / <alpha-value>)',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', ...indicStack],
        sans: ['"Plus Jakarta Sans"', ...indicStack],
        mono: ['"Fira Code"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        subtle: '0 1px 2px 0 rgba(23, 37, 29, 0.04)',
        card: '0 2px 8px -2px rgba(23, 37, 29, 0.06), 0 1px 2px 0 rgba(23, 37, 29, 0.04)',
        dock: '0 8px 24px -8px rgba(23, 37, 29, 0.14), 0 0 0 1px rgba(23, 37, 29, 0.06)',
        emeraldGlow: '0 4px 14px -4px rgba(20, 83, 45, 0.18)',
      },
      borderRadius: {
        sm: '4px',
        DEFAULT: '8px',
        md: '10px',
        lg: '12px',
        xl: '14px',
        '2xl': '16px',
      },
    },
  },
  corePlugins: {
    preflight: false,
  },
  plugins: [],
};
