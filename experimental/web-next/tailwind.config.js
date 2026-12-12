/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  corePlugins: { preflight: false },   // giữ nền CSS riêng của Analog Summer
  theme: { extend: {
    colors: { black: '#25221F', cream: '#E9DFC9', paper: '#F4EBDD', terra: '#B3261E', olive: '#8E2B22', brown: '#806D58', yellow: '#D4B77B', soft: '#5E5043' },
    fontFamily: { serif: ['Lora', 'Georgia', 'serif'], sans: ['Source Sans 3', 'system-ui', 'sans-serif'], mono: ['IBM Plex Mono', 'Liberation Mono', 'monospace'], hand: ['Playwrite VN', 'HandFallback', 'serif'] },
  } },
  plugins: [],
}
