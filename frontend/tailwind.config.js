/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        dark: {
          bg: "#0B111E",
          card: "rgba(18, 26, 43, 0.75)",
          border: "rgba(255, 255, 255, 0.08)",
          subtext: "#8E9EB5",
        },
      },
    },
  },
  plugins: [],
};

