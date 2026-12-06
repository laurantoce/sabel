import { t } from '#lib/i18n/index.svelte.ts';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ConfirmState extends Required<ConfirmOptions> {
  resolve: (value: boolean) => void;
}

/** What `<ConfirmDialog />` (mounted once in the root layout) shows. */
export const confirmation = $state<{ current: ConfirmState | null }>({ current: null });

/** App-wide replacement for the native `confirm()`: resolves true on confirm, else false. */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    confirmation.current?.resolve(false);
    confirmation.current = {
      cancelLabel: t('common.cancel'),
      danger: false,
      ...options,
      resolve
    };
  });
}

export function respond(value: boolean): void {
  confirmation.current?.resolve(value);
  confirmation.current = null;
}
