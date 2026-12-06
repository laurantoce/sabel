import { t } from '#lib/i18n/index.svelte.ts';

/** A sentence for the user. Matches on `name` so screens need not load the client to show it. */
export function aiErrorMessage(e: unknown): string {
  const name = e instanceof Error ? e.name : '';
  if (name === 'AiFormatError') return t('ai.badAnswer');
  if (name === 'AiNoGarmentsError') return t('ai.noGarmentsYet');
  const message = e instanceof Error ? e.message : String(e);
  return t('ai.failed').replace('{message}', message);
}
