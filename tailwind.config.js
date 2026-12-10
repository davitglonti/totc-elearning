/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        unarai: {
          violet: "#6C2BFF",
          'violet-deep': "#5218E5",
          'violet-light': "#F5F2FF",
          lavender: "#A855F7",
          lilac: "#C084FC",
          obsidian: "#0B0719",
          surface: "#FAFAFB",
        },
        totc: {
          teal: "#6C2BFF",
          'teal-light': "#F4F4F6",
          'teal-dark': "#5218E5",
          cyan: "#7C3AED",
          mint: "#10B981",
          navy: "#0B0719",
          purple: "#5B21F7",
          dark: "#0B0719",
          orange: "#F59E0B",
          coral: "#F67766",
          pink: "#D7577D",
          red: "#BA1A1A",
          gray: "#52525B",
          'gray-light': "#F4F4F6",
          'gray-dark': "#27272A",
          'gray-sub': "#52525B",
        },
        eco: {
          surface: "#FAFAFB",
          card: "#FFFFFF",
          low: "#F4F4F6",
          container: "#ECECEF",
          high: "#E4E4E7",
          indigo: "#6C2BFF",
          deep: "#5218E5",
          emerald: "#10B981",
          'emerald-deep': "#006C49",
          ink: "#0B0719",
          muted: "#52525B",
          border: "#E4E4E7",
        }
      },
      fontFamily: {
        sans: ['"Noto Sans Georgian"', '"Noto Sans"', '"Inter"', 'sans-serif'],
        poppins: ['"Noto Sans Georgian"', '"Inter"', 'sans-serif'],
        nunito: ['"Inter"', '"Noto Sans Georgian"', 'sans-serif'],
      },
      boxShadow: {
        'totc-card': '0 1px 3px 0 rgba(11, 7, 25, 0.04), 0 1px 2px -1px rgba(11, 7, 25, 0.03)',
        'totc-float': '0 10px 18px -3px rgba(108, 43, 255, 0.16), 0 4px 8px -4px rgba(108, 43, 255, 0.08)',
        'totc-subtle': '0 20px 25px -5px rgba(11, 7, 25, 0.07), 0 8px 10px -6px rgba(11, 7, 25, 0.04)',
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
