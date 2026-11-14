/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          200: '#99f6e4',
          300: '#5eead4',
          400: '#2dd4bf',
          500: '#14b8a6', // Teal primary
          600: '#0d9488',
          700: '#0f766e',
          800: '#115e59',
          900: '#134e4a',
          950: '#042f2e',
        },
        navy: {
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a', // Deep Blue / Slate
          950: '#060a14',
        },
      },
      boxShadow: {
        '3d-sm':
          '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 12px -2px rgba(15, 23, 42, 0.06), inset 0 1px 0 0 rgba(255, 255, 255, 0.9)',
        '3d-md':
          '0 2px 4px rgba(15, 23, 42, 0.04), 0 12px 28px -6px rgba(15, 23, 42, 0.08), 0 24px 48px -12px rgba(15, 23, 42, 0.05), inset 0 1px 0 0 rgba(255, 255, 255, 0.95)',
        '3d-lg':
          '0 4px 8px rgba(15, 23, 42, 0.05), 0 20px 45px -10px rgba(15, 23, 42, 0.12), 0 36px 72px -18px rgba(15, 23, 42, 0.08), inset 0 1px 0 0 rgba(255, 255, 255, 1)',
        '3d-dark':
          '0 4px 12px rgba(0, 0, 0, 0.45), 0 20px 44px -10px rgba(0, 0, 0, 0.6), inset 0 1px 0 0 rgba(255, 255, 255, 0.08)',
        'keycap':
          '0 2px 0 0 #cbd5e1, 0 4px 8px -2px rgba(15, 23, 42, 0.08), inset 0 1px 0 0 #ffffff',
        'keycap-dark':
          '0 2px 0 0 #0f172a, 0 4px 10px -2px rgba(0, 0, 0, 0.6), inset 0 1px 0 0 rgba(255, 255, 255, 0.08)',
      },
      keyframes: {
        floatSlow: {
          '0%, 100%': { transform: 'translate3d(0, 0px, 0)' },
          '50%': { transform: 'translate3d(0, -6px, 0)' },
        },
      },
      animation: {
        'float-slow': 'floatSlow 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
