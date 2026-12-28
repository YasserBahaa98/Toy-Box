import { defineConfig } from 'vite';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Every folder in games/ that has an index.html is a page. Nothing to register by hand.
const root = import.meta.dirname;
const games = readdirSync(resolve(root, 'games')).filter((id) => existsSync(resolve(root, 'games', id, 'index.html')));

// The <head> every page needs, kept in one place, plus shared/page.js (service worker, home button, zoom guard).
const commonHead = () => ({
  name: 'common-head',
  transformIndexHtml: {
    order: 'pre',
    handler: (html, { path }) => {
      const meta = (name, content) => ({ tag: 'meta', attrs: { name, content }, injectTo: 'head-prepend' });
      return [
        { tag: 'meta', attrs: { charset: 'utf-8' }, injectTo: 'head-prepend' },
        meta('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'),
        meta('mobile-web-app-capable', 'yes'),
        meta('apple-mobile-web-app-capable', 'yes'),
        meta('apple-mobile-web-app-status-bar-style', 'black-translucent'),
        ...(path.includes('/games/') ? [] : [meta('description', 'Funny 3D games for little hands: draw, drag, build, race and make music. No ads, works offline')]),
        meta('apple-mobile-web-app-title', 'Game Box B'),
        meta('theme-color', '#3fb8f0'),
        { tag: 'link', attrs: { rel: 'manifest', href: '/manifest.webmanifest' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/icon-180.png' }, injectTo: 'head' },
        ...(path.includes('/games/') ? [{ tag: 'script', attrs: { type: 'module', src: '/shared/page.js' }, injectTo: 'head' }] : []),
      ];
    },
  },
});

export default defineConfig({
  base: './', // works from any address, so renaming the repo needs no change here
  appType: 'mpa',
  plugins: [commonHead()],
  // build time (UTC), shown small on the grid so you can tell which version a phone is running
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(5, 16).replace('T', ' ')) },
  server: { port: 5173, host: true },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: Object.fromEntries([['home', resolve(root, 'index.html')], ...games.map((id) => [id, resolve(root, 'games', id, 'index.html')])]),
      // one three.js file, cached once and reused by every game
      output: { manualChunks: (id) => (/node_modules\/three\//.test(id) ? 'three' : undefined) },
    },
  },
});
