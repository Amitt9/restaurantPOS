/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand:  { DEFAULT: "#1A56A0", light: "#E6F1FB", dark: "#0F2D5E" },
        success:{ DEFAULT: "#166534", bg: "#DCFCE7" },
        warn:   { DEFAULT: "#92400E", bg: "#FEF3C7" },
        danger: { DEFAULT: "#7F1D1D", bg: "#FEE2E2" },
      },
      fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] },
      keyframes: {
        fadeIn:  { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        slideIn: { from: { transform: "translateX(-8px)", opacity: "0" }, to: { transform: "translateX(0)", opacity: "1" } },
        pulse2:  { "0%,100%": { opacity: "1" }, "50%": { opacity: ".5" } },
      },
      animation: {
        fadeIn:  "fadeIn 0.15s ease-out",
        slideIn: "slideIn 0.15s ease-out",
        pulse2:  "pulse2 1s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
