import { Capacitor } from '@capacitor/core';
import { resolve } from '$app/paths';
import { offerUpdate } from './banner.svelte.ts';

/** Calls `onWaiting` when a new worker is installed and waiting behind a running one. */
export function watchForUpdate(
  reg: Pick<ServiceWorkerRegistration, 'waiting' | 'installing' | 'addEventListener'>,
  container: Pick<ServiceWorkerContainer, 'controller'>,
  onWaiting: () => void
): void {
  // Without a controller this is the first install: nothing old to replace.
  const check = () => reg.waiting && container.controller && onWaiting();
  check();
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    worker?.addEventListener('statechange', () => worker.state === 'installed' && check());
  });
}

/** Activates the waiting worker, then reloads once it controls the page. */
export function applyUpdate(
  reg: Pick<ServiceWorkerRegistration, 'waiting'>,
  container: Pick<ServiceWorkerContainer, 'addEventListener'>,
  reload: () => void
): void {
  container.addEventListener('controllerchange', reload, { once: true });
  reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
}

/** Registers the service worker (web only) and offers a new version when one is waiting. */
export async function startWebUpdates(): Promise<void> {
  if (import.meta.env.DEV || Capacitor.isNativePlatform() || !('serviceWorker' in navigator))
    return;
  const container = navigator.serviceWorker;
  const reg = await container.register(resolve('/') + 'service-worker.js');
  watchForUpdate(reg, container, () =>
    offerUpdate('', () => applyUpdate(reg, container, () => location.reload()))
  );
  // A long-lived tab only looks for a new worker on navigation; also look when it comes back.
  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - last > 60 * 60 * 1000) {
      last = Date.now();
      void reg.update().catch(() => {});
    }
  });
}
