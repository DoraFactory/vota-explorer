/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // yes: '#3fb68b',
        // no: '#ff5353',
        // info: '#00b2ff',
        yes: '#00B28F',
        no: '#CC0021',
        info: '#7B7B9D',
        main: 'var(--text-main)',
        secondary: 'var(--text-secondary)',
        active: 'var(--bg-active)',
      }
    },
  },
  plugins: [require('daisyui')],
  daisyui: {
    themes: [
      {
        light: {
          ...require('daisyui/src/theming/themes')['[data-theme=light]'],
          // primary: '#666cff',
          primary: '#ff791e',
        },
      },
      {
        dark: {
          ...require('daisyui/src/theming/themes')['[data-theme=dark]'],
          // primary: '#666cff',
          primary: '#ff791e',
          'base-100': '#15171c',
          'base-200': '#101115'
        },
      },
    ],
  },
};
