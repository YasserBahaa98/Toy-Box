import { defineConfig } from 'vite';

// base './' so the build works from any sub-path (GitHub Pages, Cloudflare Pages, itch.io...)
export default defineConfig({
  base: './',
  // build time (UTC), shown on the start screen so you can tell which version a phone is running
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(5, 16).replace('T', ' ')) },
  server: { port: 5173, host: true },
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
});
