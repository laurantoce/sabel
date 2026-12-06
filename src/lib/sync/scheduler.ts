// When to sync: at start, when the app is visible again, 2 s after a local write and every
// 5 minutes while visible and online. Loaded only when sync is configured.
import { deps } from './deps.ts';
import { isSyncing, syncOnce, type SyncResult } from './engine.ts';
import { syncStatus } from './status.svelte.ts';

const DEBOUNCE_MS = 2000;
const EVERY_MS = 5 * 60 * 1000;

let stop: (() => void) | undefined;
let debounce: ReturnType<typeof setTimeout> | undefined;

export async function syncNow(): Promise<SyncResult> {
  syncStatus.running = true;
  try {
    const result = await syncOnce(deps);
    if (result.pending) schedule();
    return result;
  } finally {
    syncStatus.running = false;
    syncStatus.tick++;
  }
}

const canRun = () => document.visibilityState === 'visible' && navigator.onLine;
const maybe = () => {
  if (canRun()) void syncNow();
};

function schedule() {
  clearTimeout(debounce);
  debounce = setTimeout(maybe, DEBOUNCE_MS);
}

export function startSync(): void {
  if (stop) return;
  const unwrite = deps.db.onWrite(() => {
    if (!isSyncing()) schedule();
  });
  const interval = setInterval(maybe, EVERY_MS);
  document.addEventListener('visibilitychange', maybe);
  window.addEventListener('online', maybe);
  stop = () => {
    unwrite();
    clearInterval(interval);
    clearTimeout(debounce);
    document.removeEventListener('visibilitychange', maybe);
    window.removeEventListener('online', maybe);
    stop = undefined;
  };
  maybe();
}

export function stopSync(): void {
  stop?.();
}
