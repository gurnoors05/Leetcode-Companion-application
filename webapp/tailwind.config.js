/** @type {import('tailwindcss').Config} */
// Colors are CSS variables (see src/index.css) so light/dark switch without dark: variants.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        board: v('board'),
        sheet: v('sheet'),
        'sheet-2': v('sheet-2'),
        ink: v('ink'),
        'ink-2': v('ink-2'),
        'ink-3': v('ink-3'),
        line: v('line'),
        blue: v('blue'),
        green: v('green'),
        amber: v('amber'),
        red: v('red'),
        'on-blue': v('on-blue'),
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
