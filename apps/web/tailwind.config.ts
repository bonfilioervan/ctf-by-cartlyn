import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cy: {
          bg: '#050506',
          panel: '#0b0b0e',
          panel2: '#111116',
          line: '#24161a',
          line2: '#3a1219',
          red: '#ff1f3d',
          red2: '#d10f2c',
          blood: '#7d0a1b',
          text: '#ececef',
          muted: '#8a8a96',
          dim: '#55555f',
          ok: '#2ee59d',
          warn: '#ffb020',
        },
      },
      fontFamily: {
        display: ['Orbitron', 'ui-sans-serif', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        neon: '0 0 0 1px rgba(255,31,61,.45), 0 0 18px rgba(255,31,61,.25)',
        'neon-lg': '0 0 0 1px rgba(255,31,61,.6), 0 0 32px rgba(255,31,61,.35)',
      },
      keyframes: {
        flicker: { '0%,19%,21%,23%,25%,54%,56%,100%': { opacity: '1' }, '20%,24%,55%': { opacity: '.55' } },
        scan: { '0%': { transform: 'translateY(-100%)' }, '100%': { transform: 'translateY(100%)' } },
        pulseRed: { '0%,100%': { boxShadow: '0 0 0 0 rgba(255,31,61,.5)' }, '50%': { boxShadow: '0 0 0 6px rgba(255,31,61,0)' } },
      },
      animation: {
        flicker: 'flicker 4s linear infinite',
        scan: 'scan 6s linear infinite',
        pulseRed: 'pulseRed 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
export default config;
