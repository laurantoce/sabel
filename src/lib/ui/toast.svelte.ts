/** The message `<Toast />` (mounted once in the root layout) shows. */
export const toast = $state<{ text: string | null }>({ text: null });

let timer: ReturnType<typeof setTimeout> | undefined;

/** Shows a short message for a moment, above any open sheet. */
export function flash(text: string, ms = 2500): void {
  clearTimeout(timer);
  toast.text = text;
  timer = setTimeout(() => (toast.text = null), ms);
}
