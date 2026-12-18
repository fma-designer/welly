/** @type {import('tailwindcss').Config} */
export default {
  content: ['./client/index.html', './client/src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        // Paleta Welly: #6980FD (iris) e #041830 (abismo)
        iris: {
          50: '#f0f2ff', 100: '#e2e6ff', 200: '#c9d0ff', 300: '#a6b2fe', 400: '#8798fd',
          500: '#6980FD', 600: '#5163e8', 700: '#414ec7', 800: '#3740a0', 900: '#30397e',
        },
        abyss: {
          50: '#eef3f9', 100: '#d5e0ee', 200: '#a9bdd6', 300: '#7792b5', 400: '#4d6a92',
          500: '#2f4b73', 600: '#1d3557', 700: '#122847', 800: '#0a1f3b', 900: '#041830', 950: '#020e1e',
        },
        // Tokens semânticos (variáveis CSS, mudam com o tema)
        bg: 'rgb(var(--bg) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        raised: 'rgb(var(--raised) / <alpha-value>)',
        panel: 'rgb(var(--panel) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        muted: 'rgb(var(--muted) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-ink': 'rgb(var(--accent-ink) / <alpha-value>)',
        inverse: 'rgb(var(--inverse) / <alpha-value>)',
        'inverse-ink': 'rgb(var(--inverse-ink) / <alpha-value>)',
        'accent-soft': 'rgb(var(--accent-soft) / <alpha-value>)',
        'goal-revenue': 'rgb(var(--goal-revenue) / <alpha-value>)',
        'goal-clients': 'rgb(var(--goal-clients) / <alpha-value>)',
        'goal-occupancy': 'rgb(var(--goal-occupancy) / <alpha-value>)',
        'goal-active': 'rgb(var(--goal-active) / <alpha-value>)',
        lime: 'rgb(var(--lime, 208 255 113) / <alpha-value>)',
        // Verde das vagas: na Lima Viva é o próprio lima; na Lilás e na Lavanda um verde-menta que combina com o lilás.
        free: 'rgb(var(--free, var(--lime, 208 255 113)) / <alpha-value>)',
        'free-ink': 'rgb(var(--free-ink, 14 15 17) / <alpha-value>)',
        chart: 'rgb(var(--chart) / <alpha-value>)',
        'tile-ink': 'rgb(var(--tile-ink) / <alpha-value>)',
        ok: 'rgb(var(--ok) / <alpha-value>)',
        warn: 'rgb(var(--warn) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
        loss: 'rgb(var(--loss, var(--danger)) / <alpha-value>)',
        'loss-ink': 'rgb(var(--loss-ink, var(--danger)) / <alpha-value>)',
      },
      // Cantos muito redondos: campos e botões pequenos 14 px, painéis 24 px, blocos e diálogos 28 px.
      borderRadius: { xl: 'var(--r-xl)', '2xl': 'var(--r-2xl)', '3xl': 'var(--r-3xl)' },
      boxShadow: {
        soft: '0 1px 2px rgb(60 46 140 / 0.04), 0 12px 32px -16px rgb(60 46 140 / 0.18)',
        pop: '0 24px 60px -20px rgb(40 30 100 / 0.35), 0 4px 12px rgb(40 30 100 / 0.08)',
      },
    },
  },
  plugins: [],
};
