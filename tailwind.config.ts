import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          app: 'var(--bg-app)',
          surface: 'var(--bg-surface)',
          elevated: 'var(--bg-elevated)',
          arena: 'var(--bg-arena)',
        },
        border: {
          primary: 'var(--border-primary)',
          subtle: 'var(--border-subtle)',
          strong: 'var(--border-strong)',
        },
        ink: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
          accent: 'var(--text-accent)',
          warn: 'var(--text-warning)',
          danger: 'var(--text-danger)',
          info: 'var(--text-info)',
          heal: 'var(--text-heal)',
          echo: 'var(--text-echo)',
        },
        focus: {
          ring: 'var(--focus-ring)',
        },
      },
      fontFamily: {
        mono: ['var(--font-mono)'],
        jp: ['var(--font-jp)'],
        ui: ['var(--font-ui)'],
      },
      borderRadius: {
        panel: 'var(--radius-panel)',
        card: 'var(--radius-card)',
        control: 'var(--radius-control)',
      },
      boxShadow: {
        panel: 'var(--shadow-panel)',
        focus: 'var(--shadow-focus)',
      },
    },
  },
  plugins: [],
} satisfies Config;
