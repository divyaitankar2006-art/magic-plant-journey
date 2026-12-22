import { defineConfig } from 'vite';

// Dual-deployment base path:
// - GitHub Pages (GitHub Actions): '/magic-plant-journey/'
// - Vercel & local dev/build: '/'
// - Can also be overridden with VITE_BASE or CLI --base=...
const base =
  process.env.VITE_BASE ||
  (process.env.GITHUB_ACTIONS === 'true' && !process.env.VERCEL
    ? '/magic-plant-journey/'
    : '/');

export default defineConfig({
  base,
  server: {
    port: 5173,
    open: false,
    host: true,
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 4096,
  },
});
