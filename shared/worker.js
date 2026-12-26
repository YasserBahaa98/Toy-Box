// Service worker registration (production only). `root` is the site root as seen from this page.
export function registerWorker(root) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const at = new URL(root, location.href);
  navigator.serviceWorker.register(new URL('sw.js', at), { scope: at.pathname, updateViaCache: 'none' }).catch(() => { /* works fine without it */ });
}
