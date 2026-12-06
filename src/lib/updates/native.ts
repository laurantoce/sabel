import { Capacitor } from '@capacitor/core';
import { offerUpdate } from './banner.svelte.ts';
import { checkForUpdate, dismissUpdate } from './check.ts';
import { settingsStore } from './store.ts';

/** In the Android app: once a day, offers the latest GitHub release when it is newer. */
export async function startNativeUpdates(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const latest = await checkForUpdate({ store: settingsStore, current: __APP_VERSION__ });
  if (!latest) return;
  // Android downloads the .apk in the system browser; the user then taps Install.
  offerUpdate(
    latest.version,
    () => void (location.href = latest.url),
    () => void dismissUpdate(settingsStore, latest.version)
  );
}
