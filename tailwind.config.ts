import type {Config} from 'tailwindcss';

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
        display: ["var(--font-plus-jakarta)", "Plus Jakarta Sans", "sans-serif"],
        body: ["var(--font-noto-sans)", "Noto Sans", "sans-serif"],
        code: ['monospace'],
      },
      colors: {
        background: 'hsl(var(--background))',
        'background-dark': '#221010',
        foreground: 'hsl(var(--foreground))',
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
      },
      boxShadow: {
        'neon': '0 0 10px rgba(242, 13, 13, 0.5), 0 0 20px rgba(242, 13, 13, 0.3)',
      }
    },
  },
  plugins: [require('tailwindcss-animate')],
} satisfies Config;
