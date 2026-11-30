import type { Config } from "tailwindcss";
import animatePlugin from "tailwindcss-animate";

const coralPalette = {
  50: "rgb(255 246 243 / <alpha-value>)",
  100: "rgb(255 230 224 / <alpha-value>)",
  200: "rgb(255 204 192 / <alpha-value>)",
  300: "rgb(255 169 150 / <alpha-value>)",
  400: "rgb(244 129 109 / <alpha-value>)",
  500: "rgb(211 79 60 / <alpha-value>)",
  600: "rgb(189 62 48 / <alpha-value>)",
  700: "rgb(154 52 44 / <alpha-value>)",
  800: "rgb(125 45 41 / <alpha-value>)",
  900: "rgb(101 38 36 / <alpha-value>)",
  950: "rgb(58 22 22 / <alpha-value>)",
};

export default {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Keep existing utility classes pointed at the Anchora palette:
        // neutral becomes warm stone and indigo becomes coral.
        neutral: {
          50: "rgb(250 248 244 / <alpha-value>)",
          100: "rgb(244 239 232 / <alpha-value>)",
          200: "rgb(231 222 211 / <alpha-value>)",
          300: "rgb(214 201 187 / <alpha-value>)",
          400: "rgb(164 148 132 / <alpha-value>)",
          500: "rgb(125 110 96 / <alpha-value>)",
          600: "rgb(94 81 70 / <alpha-value>)",
          700: "rgb(69 57 49 / <alpha-value>)",
          800: "rgb(46 38 33 / <alpha-value>)",
          900: "rgb(34 28 24 / <alpha-value>)",
          950: "rgb(24 20 17 / <alpha-value>)",
        },
        indigo: coralPalette,
        coral: coralPalette,
        sage: {
          50: "rgb(246 248 242 / <alpha-value>)",
          100: "rgb(233 239 225 / <alpha-value>)",
          200: "rgb(214 226 202 / <alpha-value>)",
          300: "rgb(185 205 166 / <alpha-value>)",
          400: "rgb(145 173 123 / <alpha-value>)",
          500: "rgb(111 143 89 / <alpha-value>)",
          600: "rgb(84 116 66 / <alpha-value>)",
          700: "rgb(65 91 52 / <alpha-value>)",
          800: "rgb(52 72 43 / <alpha-value>)",
          900: "rgb(43 59 37 / <alpha-value>)",
          950: "rgb(22 32 19 / <alpha-value>)",
        },
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        chart: {
          "1": "hsl(var(--chart-1))",
          "2": "hsl(var(--chart-2))",
          "3": "hsl(var(--chart-3))",
          "4": "hsl(var(--chart-4))",
          "5": "hsl(var(--chart-5))",
        },
      },
      fontFamily: {
        // 标题用衬线字体 Fraunces，对应设计稿里的 Fraunces。
        display: ["var(--font-fraunces)", "Georgia", "serif"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [animatePlugin],
} satisfies Config;
