/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        totc: {
          teal: "#4F46E5",
          'teal-light': "#EEF2FF",
          'teal-dark': "#3525CD",
          cyan: "#6366F1",
          mint: "#10B981",
          navy: "#131B2E",
          purple: "#3525CD",
          dark: "#0F172A",
          orange: "#F59E0B",
          coral: "#F67766",
          pink: "#D7577D",
          red: "#BA1A1A",
          gray: "#464555",
          'gray-light': "#F2F3FF",
          'gray-dark': "#334155",
          'gray-sub': "#464555",
        },
        eco: {
          surface: "#FAF8FF",
          card: "#FFFFFF",
          low: "#F2F3FF",
          container: "#EAEDFF",
          high: "#E2E7FF",
          indigo: "#4F46E5",
          deep: "#3525CD",
          emerald: "#10B981",
          'emerald-deep': "#006C49",
          ink: "#131B2E",
          muted: "#464555",
          border: "#E2E8F0",
        }
      },
      fontFamily: {
        sans: ['"Noto Sans Georgian"', '"Noto Sans"', '"Inter"', 'sans-serif'],
        poppins: ['"Noto Sans Georgian"', '"Inter"', 'sans-serif'],
        nunito: ['"Inter"', '"Noto Sans Georgian"', 'sans-serif'],
      },
      boxShadow: {
        'totc-card': '0 1px 3px 0 rgba(15, 23, 42, 0.04), 0 1px 2px -1px rgba(15, 23, 42, 0.03)',
        'totc-float': '0 10px 15px -3px rgba(79, 70, 229, 0.12), 0 4px 6px -4px rgba(79, 70, 229, 0.06)',
        'totc-subtle': '0 20px 25px -5px rgba(15, 23, 42, 0.06), 0 8px 10px -6px rgba(15, 23, 42, 0.03)',
      },
      borderRadius: {
        '20': '20px',
        '24': '24px',
        '30': '30px',
        '40': '40px',
      }
    },
  },
  plugins: [],
}
