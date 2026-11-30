const color = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: color('brand'),
          dark: color('brand-pressed'),
          strong: color('brand-strong'),
          tint: color('brand-tint'),
          wash: color('brand-wash'),
          accent: color('brand-accent'),
          'accent-soft': color('brand-accent-soft'),
          'on-accent': color('brand-on-accent'),
          'on-dark': color('brand-on-dark'),
          'on-dark-muted': color('brand-on-dark-muted'),
        },
        focus: color('focus'),
        amber: {
          DEFAULT: color('amber'),
          text: color('amber-text'),
          bg: color('amber-bg'),
          border: color('amber-border'),
        },
        danger: {
          DEFAULT: color('danger'),
          strong: color('danger-strong'),
          bg: color('danger-bg'),
        },
        slate: {
          DEFAULT: color('slate'),
          text: color('slate-text'),
          bg: color('slate-bg'),
        },
        surface: {
          DEFAULT: color('surface'),
          raised: color('surface-raised'),
          container: color('surface-container'),
          high: color('surface-high'),
          muted: color('surface-muted'),
        },
        ink: {
          DEFAULT: color('ink'),
          soft: color('ink-soft'),
          muted: color('ink-muted'),
        },
        outline: {
          DEFAULT: color('outline'),
          soft: color('outline-soft'),
          hair: color('outline-hair'),
        },
      },
      backgroundColor: {
        // Existing screens use bg-white for cards and fields. Only the
        // background utility follows the raised surface; text-white stays white.
        white: color('surface-raised'),
        brand: {
          DEFAULT: color('brand-action'),
          hover: color('brand-hover'),
          strong: color('brand-hover'),
        },
        amber: { DEFAULT: color('amber-fill') },
        danger: { DEFAULT: color('danger-fill') },
        slate: { DEFAULT: color('slate-fill') },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        sm: ['0.875rem', { lineHeight: '1.375rem' }],
        // Type roles from the Figma foundations; weight travels with the size.
        'page-title': [
          '1.75rem',
          { lineHeight: '2.25rem', letterSpacing: '-0.01em', fontWeight: '600' },
        ],
        'section-title': ['1.25rem', { lineHeight: '1.75rem', fontWeight: '600' }],
        'card-title': ['1rem', { lineHeight: '1.5rem', fontWeight: '600' }],
        figure: ['1.75rem', { lineHeight: '2.25rem', fontWeight: '600' }],
      },
      borderRadius: {
        field: '8px', // inputs, buttons
        card: '12px', // cards, panels
        sheet: '12px', // bottom sheets
        phone: '42px', // device frame (design canvas)
      },
      boxShadow: {
        // Soft green-tinted elevation used on cards and the device frame.
        card: '0 1px 3px rgba(0, 40, 20, 0.08)',
        sheet: '0 -12px 40px rgba(0, 0, 0, 0.16)',
      },
    },
  },
  plugins: [],
};
