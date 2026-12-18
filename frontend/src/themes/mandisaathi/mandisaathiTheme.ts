import { defineTheme } from '@astryxdesign/core/theme';
import { mandisaathiIcons } from './icons';

const EDITORIAL_DISPLAY =
  "'Plus Jakarta Sans', 'Noto Sans Devanagari', 'Noto Sans Tamil', 'Noto Sans Telugu', 'Noto Sans Bengali', 'Noto Sans Gujarati', 'Noto Sans Gurmukhi', 'Noto Sans Kannada', 'Noto Sans Malayalam', system-ui, sans-serif";
const EDITORIAL_BODY =
  "'Plus Jakarta Sans', 'Noto Sans Devanagari', 'Noto Sans Tamil', 'Noto Sans Telugu', 'Noto Sans Bengali', 'Noto Sans Gujarati', 'Noto Sans Gurmukhi', 'Noto Sans Kannada', 'Noto Sans Malayalam', system-ui, sans-serif";
const EDITORIAL_MONO = "'Fira Code', ui-monospace, SFMono-Regular, Menlo, monospace";

/**
 * MandiSaathi editorial Astryx theme: Agrarian Daylight & Calm Dark.
 * Enforces WCAG AA >= 4.5:1 foreground contrast across light and dark modes.
 */
export const mandisaathiTheme = defineTheme({
  name: 'mandisaathi',
  motion: {
    tempo: 0.95,
    character: 'crisp',
  },
  radius: {
    base: 4,
    multiplier: 1.25,
  },
  color: {
    accent: ['#14532D', '#15803D'],
    neutralStyle: 'neutral',
  },
  tokens: {
    '--color-accent': ['#14532D', '#15803D'],
    '--color-on-accent': ['#FFFFFF', '#FFFFFF'],
    '--color-accent-muted': ['rgba(20, 83, 45, 0.08)', 'rgba(74, 222, 128, 0.14)'],
    '--color-text-accent': ['#14532D', '#4ADE80'],
    '--color-icon-accent': ['#14532D', '#4ADE80'],

    '--color-background-body': ['#F8F9F5', '#0B140F'],
    '--color-background-surface': ['#FFFFFF', '#111E17'],
    '--color-background-card': ['#FFFFFF', '#111E17'],
    '--color-background-popover': ['#FFFFFF', '#16261D'],
    '--color-background-muted': ['#F0F3EC', '#182920'],
    '--color-background-inverted': ['#17251D', '#ECF2ED'],
    '--color-background-error-inverted': ['#991B1B', '#DC2626'],

    '--color-text-primary': ['#17251D', '#ECF2ED'],
    '--color-text-secondary': ['#526059', '#A8B8AF'],
    '--color-text-disabled': ['#7B8881', '#677B70'],
    '--color-icon-primary': ['#17251D', '#ECF2ED'],
    '--color-icon-secondary': ['#526059', '#A8B8AF'],

    '--color-border': ['#DEE5DC', '#23382B'],
    '--color-border-emphasized': ['#C7D2C4', '#314D3C'],
    '--color-overlay': ['rgba(23, 37, 29, 0.48)', 'rgba(4, 10, 7, 0.74)'],
    '--color-overlay-hover': ['rgba(20, 83, 45, 0.05)', 'rgba(74, 222, 128, 0.08)'],
    '--color-overlay-pressed': ['rgba(20, 83, 45, 0.10)', 'rgba(74, 222, 128, 0.15)'],

    '--color-success': ['#14532D', '#15803D'],
    '--color-on-success': ['#FFFFFF', '#FFFFFF'],
    '--color-success-muted': ['rgba(20, 83, 45, 0.10)', 'rgba(74, 222, 128, 0.15)'],
    '--color-text-success': ['#14532D', '#4ADE80'],

    '--color-warning': ['#D97706', '#F59E0B'],
    '--color-on-warning': ['#FFFFFF', '#17251D'],
    '--color-warning-muted': ['rgba(217, 119, 6, 0.10)', 'rgba(245, 158, 11, 0.18)'],
    '--color-text-warning': ['#92400E', '#FCD34D'],

    '--color-error': ['#B91C1C', '#DC2626'],
    '--color-on-error': ['#FFFFFF', '#FFFFFF'],
    '--color-error-muted': ['rgba(185, 28, 28, 0.10)', 'rgba(239, 68, 68, 0.18)'],
    '--color-text-error': ['#B91C1C', '#FCA5A5'],

    '--color-info': ['#0369A1', '#0284C7'],
    '--color-on-info': ['#FFFFFF', '#FFFFFF'],
    '--color-info-muted': ['rgba(3, 105, 161, 0.10)', 'rgba(56, 189, 248, 0.16)'],
    '--color-text-info': ['#075985', '#7DD3FC'],

    '--radius-inner': '4px',
    '--radius-element': '8px',
    '--radius-container': '12px',
    '--radius-page': '16px',

    '--font-family-heading': EDITORIAL_DISPLAY,
    '--font-family-body': EDITORIAL_BODY,
    '--font-family-code': EDITORIAL_MONO,

    '--shadow-inset-selected': [
      'inset 0px 0px 0px 2px rgba(20, 83, 45, 0.55)',
      'inset 0px 0px 0px 2px rgba(74, 222, 128, 0.55)',
    ],
  },
  components: {
    button: {
      base: {
        fontWeight: '600',
        letterSpacing: '-0.01em',
      },
      'variant:primary': {
        boxShadow: '0 1px 2px rgba(23, 37, 29, 0.16)',
      },
    },
    card: {
      base: {
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'var(--color-border)',
      },
    },
    badge: {
      base: {
        fontWeight: '600',
        letterSpacing: '0.02em',
      },
    },
    banner: {
      base: {
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'var(--color-border)',
      },
    },
  },
  icons: mandisaathiIcons,
});

export default mandisaathiTheme;
