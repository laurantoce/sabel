import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

/** Android back closes the top sheet or dialog first, then goes back, then leaves the app. */
export function handleAndroidBack(): void {
  if (!Capacitor.isNativePlatform()) return;
  void App.addListener('backButton', ({ canGoBack }) => {
    // ponytail: last open modal in DOM order is the top one; keep a modal stack if sheets
    // ever open out of DOM order.
    const top = [...document.querySelectorAll<HTMLDialogElement>('dialog:modal')].at(-1);
    if (top) top.dispatchEvent(new Event('cancel', { cancelable: true }));
    else if (canGoBack) history.back();
    else void App.exitApp();
  });
}
