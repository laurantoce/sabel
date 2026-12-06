/** The update `<UpdateBanner />` (mounted once in the root layout) offers, if any. */
export const banner = $state<{
  version: string | null;
  apply: (() => void) | null;
  dismiss: (() => void) | null;
}>({ version: null, apply: null, dismiss: null });

/** Shows the banner until the user taps Update or dismisses it. */
export function offerUpdate(version: string, apply: () => void, onDismiss?: () => void): void {
  banner.version = version;
  banner.apply = apply;
  banner.dismiss = () => {
    banner.version = null;
    banner.apply = null;
    onDismiss?.();
  };
}
