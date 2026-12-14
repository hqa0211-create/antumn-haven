import { registerSW } from 'virtual:pwa-register';

/**
 * Registers the Workbox service worker (production builds only — see main.tsx).
 * With `registerType: 'autoUpdate'` a new deployment activates on the next load, so the iPad
 * does not keep running a stale preview build.
 */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  registerSW({
    immediate: true,
    onRegisterError(error: unknown) {
      console.warn('[sw] registration failed', error);
    },
  });
}
