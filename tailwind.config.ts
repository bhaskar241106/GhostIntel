import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg-main)",
        surface: "var(--bg-surface)",
        "surface-muted": "var(--bg-surface-muted)",
        border: "var(--border-structural)",
        "border-subtle": "var(--border-subtle)",
        text: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
        },
        telemetry: "var(--accent-telemetry)",
        protected: "var(--status-protected)",
        unknown: "var(--status-unknown)",
        exposure: "var(--status-exposure)",
      },
      fontFamily: {
        display: ["var(--font-space-grotesk)", "sans-serif"],
        sans: ["var(--font-inter)", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "monospace"],
      },
      borderRadius: {
        none: "0px",
        xs: "2px",
        sm: "3px",
        md: "4px",
      },
    },
  },
  plugins: [],
};

export default config;
