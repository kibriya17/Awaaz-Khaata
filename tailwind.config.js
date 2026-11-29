/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
        },
        ink: '#0f172a',
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        urdu: ['"Noto Nastaliq Urdu"', 'Jameel Noori Nastaleeq', 'serif'],
      },
      minHeight: { tap: '48px' },
      minWidth: { tap: '48px' },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04), 0 10px 30px -18px rgba(15, 23, 42, 0.28)',
        lift: '0 2px 4px rgba(15, 23, 42, 0.04), 0 18px 40px -20px rgba(22, 163, 74, 0.35)',
      },
    },
  },
  plugins: [],
}
