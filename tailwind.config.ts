import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["Figtree", "Roboto", "Helvetica", "Arial", "sans-serif"] },
      colors: {
        primary: { DEFAULT: "#0073ea", hover: "#0060b9", soft: "#cce5ff" },
        ink: { DEFAULT: "#323338", soft: "#676879" },
        line: "#d0d4e4",
        canvas: "#f6f7fb",
      },
      boxShadow: { pop: "0 6px 20px rgba(0,0,0,.18)" },
    },
  },
  plugins: [],
} satisfies Config;
