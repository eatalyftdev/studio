import type {Config} from 'tailwindcss';
// ESM import — `require()` is not defined in an ES module (this file is loaded
// as ESM on modern Node). The previous `require('tailwindcss-animate')` passed
// `tsc` but threw "ReferenceError: require is not defined" at PostCSS runtime,
// which killed the dev server on the first page compile.
import tailwindcssAnimate from 'tailwindcss-animate';

export default {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    screens: {
      xs:  '320px',
      sm:  '480px',
      md:  '768px',
      lg:  '1024px',
      xl:  '1280px',
      '2xl': '1536px',
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-poppins)", "Poppins", "system-ui", "sans-serif"],
        display: ["var(--font-poppins)", "Poppins", "system-ui", "sans-serif"],
        body: ["var(--font-poppins)", "Poppins", "system-ui", "sans-serif"],
        code: ['monospace'],
      },
      colors: {
        background: 'hsl(var(--background))',
        'background-dark': '#221010',
        foreground: 'hsl(var(--foreground))',
        brand: {
          DEFAULT: 'var(--el-brand-primary)',
          hover: 'var(--el-brand-hover)',
          active: 'var(--el-brand-active)',
          fg: 'var(--el-brand-fg)',
          soft: 'var(--el-brand-soft)',
          'soft-strong': 'var(--el-brand-soft-strong)',
          glow: 'var(--el-glow)',
          // Small red body text on soft/tinted backgrounds (§7 brand decision).
          // --el-brand-primary (#DC2626) passes on fills but measures 4.14:1
          // as small text on soft tints; use text-brand-red-text there instead.
          'red-text': 'var(--el-brand-text)',
        },
        surface: {
          DEFAULT: 'var(--el-bg-surface)',
          elevated: 'var(--el-bg-elevated)',
        },
        ink: 'var(--el-ink)',
        'border-soft': 'var(--el-border-default)',
        success: {
          DEFAULT: 'var(--el-success)',
          soft: 'var(--el-success-soft)',
        },
        warning: {
          DEFAULT: 'var(--el-warning)',
          soft: 'var(--el-warning-soft)',
        },
        error: {
          DEFAULT: 'var(--el-error)',
          soft: 'var(--el-error-soft)',
        },
        info: {
          DEFAULT: 'var(--el-info)',
          soft: 'var(--el-info-soft)',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        'text-muted': '#cb9090',
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        chart: {
          '1': 'hsl(var(--chart-1))',
          '2': 'hsl(var(--chart-2))',
          '3': 'hsl(var(--chart-3))',
          '4': 'hsl(var(--chart-4))',
          '5': 'hsl(var(--chart-5))',
        },
        "surface-dark": "#2a1515",
        "surface-highlight": "hsl(var(--surface-highlight))",
        "card-dark": "#2d1b1b",
        "card-border": "#492222",
        "surface-card": "#2a2a2a",
      },
      borderRadius: {
        lg: "0.75rem", 
        xl: "1rem",
        "2xl": "1.25rem",
        "3xl": "1.5rem",
        card: "var(--el-radius-card)",
        pill: "var(--el-radius-pill)",
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      transitionDuration: {
        '1000': '1000ms',
        '2000': '2000ms',
        '3000': '3000ms',
        '5000': '5000ms',
      },
      keyframes: {
        'accordion-down': {
          from: {
            height: '0',
          },
          to: {
            height: 'var(--radix-accordion-content-height)',
          },
        },
        'accordion-up': {
          from: {
            height: 'var(--radix-accordion-content-height)',
          },
          to: {
            height: '0',
          },
        },
        'fade-in-down': {
          '0%': {
            opacity: '0',
            transform: 'translateY(-20px)',
          },
          '100%': {
            opacity: '1',
            transform: 'translateY(0)',
          },
        },
        'infinite-scroll': {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        'bot-float': {
          '0%, 100%': { transform: 'translateY(0) rotate(-2deg)' },
          '50%': { transform: 'translateY(-8px) rotate(2deg)' },
        },
        'bot-wave': {
          '0%, 100%': { transform: 'scale(1) rotate(0deg)' },
          '50%': { transform: 'scale(1.04) rotate(-3deg)' },
        },
        'car-cruise': {
          '0%, 100%': { transform: 'translateX(0) translateY(0)' },
          '25%': { transform: 'translateX(2px) translateY(-2px)' },
          '50%': { transform: 'translateX(0) translateY(0)' },
          '75%': { transform: 'translateX(-2px) translateY(-1px)' },
        },
        'car-drive': {
          '0%': { transform: 'translateX(-120%) scaleX(1)' },
          '45%': { transform: 'translateX(0%) scaleX(1)' },
          '50%': { transform: 'translateX(0%) scaleX(-1)' },
          '95%': { transform: 'translateX(120%) scaleX(-1)' },
          '100%': { transform: 'translateX(120%) scaleX(-1)' },
        },
        'road-scroll': {
          '0%': { backgroundPosition: '0 0' },
          '100%': { backgroundPosition: '-40px 0' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
        'marquee-reverse': {
          '0%': { transform: 'translateX(-50%)' },
          '100%': { transform: 'translateX(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'float-slow': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'pulse-glow': {
          '0%, 100%': { opacity: '0.6' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        'fade-in-down': 'fade-in-down 0.5s ease-out',
        'infinite-scroll': 'infinite-scroll 40s linear infinite',
        'bot-float': 'bot-float 3.5s ease-in-out infinite',
        'bot-wave': 'bot-wave 2s ease-in-out infinite',
        'car-cruise': 'car-cruise 2.2s ease-in-out infinite',
        'car-drive': 'car-drive 6s ease-in-out infinite',
        'road-scroll': 'road-scroll 0.5s linear infinite',
        marquee: 'marquee 40s linear infinite',
        'marquee-slow': 'marquee 60s linear infinite',
        'marquee-reverse': 'marquee-reverse 40s linear infinite',
        shimmer: 'shimmer 2.2s linear infinite',
        float: 'float 6s ease-in-out infinite',
        'float-slow': 'float-slow 5s ease-in-out infinite',
        'pulse-glow': 'pulse-glow 3s ease-in-out infinite',
      },
      backgroundImage: {
        'brand-gradient': 'var(--el-brand-gradient)',
        'brand-radial': 'radial-gradient(1200px 600px at 50% 0%, var(--el-glow) 0%, transparent 60%)',
      },
      boxShadow: {
        'neon': '0 0 10px rgba(242, 13, 13, 0.5), 0 0 20px rgba(242, 13, 13, 0.3)',
        'glow-brand': '0 0 48px 0 var(--el-glow)',
        card: 'var(--el-shadow-card)',
        pop: 'var(--el-shadow-pop)',
      }
    },
  },
  plugins: [tailwindcssAnimate],
} satisfies Config;
