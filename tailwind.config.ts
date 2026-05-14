import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        'fg-bg': '#0a0a0a',
        'fg-card': '#1a1a1a',
        'fg-card-hover': '#222222',
        'fg-gold': '#c9a96e',
        'fg-text': '#f5f5f5',
        'fg-text-secondary': '#999999',
        'fg-border': '#2a2a2a',
      },
      fontFamily: {
        'orbitron': ['Orbitron', 'sans-serif'],
        'noto-sans': ['Noto Sans SC', 'sans-serif'],
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic': 'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
      },
      animation: {
        'gradient-shift': 'gradient-shift 8s ease infinite',
        'float-blob': 'float-blob 12s ease-in-out infinite',
        'bounce-down': 'bounce-down 2s ease-in-out infinite',
        'logo-glow': 'logo-glow 3s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}

export default config
