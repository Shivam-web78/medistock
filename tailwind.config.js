export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {
    colors: { forest: { 50:'#eef6f1', 100:'#d7eadf', 600:'#1f6b47', 700:'#175336', 800:'#0f3d28', 900:'#0a2a1b' }, emerald2: '#10b981' },
    fontFamily: { sans: ['"Source Sans 3"','system-ui','sans-serif'], display: ['"Fraunces"','Georgia','serif'] }
  } },
  plugins: []
}
