import type { Config } from "tailwindcss";

// Tailwind v4: Theme is defined via @theme in globals.css
// This file is minimal — only content paths needed
const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
};

export default config;
