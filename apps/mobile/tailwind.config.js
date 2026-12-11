/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  // O app é sempre escuro; o modo 'class' evita erro do NativeWind na versão web
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Cores das situações do pedido (verde, amarelo e vermelho)
        ok: { DEFAULT: '#22c55e', soft: '#052e16' },
        warn: { DEFAULT: '#facc15', soft: '#3a2f05' },
        late: { DEFAULT: '#ef4444', soft: '#3b0a0a' },
        brand: { DEFAULT: '#f59e0b', dark: '#b45309' },
      },
    },
  },
  plugins: [],
};
