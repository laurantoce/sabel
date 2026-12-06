<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { t } from '#lib/i18n/index.svelte.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import { isReady } from './config.ts';
  import { aiErrorMessage } from './errors.ts';
  import type { GarmentAnalysis } from './parse.ts';
  import { loadAiConfig } from './store.ts';

  let {
    file,
    auto = false,
    onresult
  }: {
    /** The picked photo; nothing shows without one. */
    file: File | null;
    /** Ask as soon as the photo is here (the batch queue, after the user chose AI once). */
    auto?: boolean;
    /** Puts the answer in the form and returns how many fields it filled. */
    onresult: (analysis: GarmentAnalysis) => number;
  } = $props();

  let ready = $state(false);
  let running = $state(false);
  let message = $state('');
  let failed = $state(false);
  let asked: File | null = null;

  onMount(() => {
    void loadAiConfig().then(
      (c) => (ready = isReady(c)),
      () => (ready = false)
    );
  });

  async function run() {
    const current = file;
    if (!current || running) return;
    asked = current;
    running = true;
    failed = false;
    message = '';
    try {
      const { analyzeGarmentPhoto } = await import('./service.ts');
      const analysis = await analyzeGarmentPhoto(current);
      // The photo was replaced meanwhile: its answer no longer applies.
      if (file !== current) return;
      const count = onresult(analysis);
      message = count
        ? t('ai.filled').replace('{count}', String(count))
        : t('garmentForm.aiNothing');
    } catch (e) {
      if (file !== current) return;
      failed = true;
      message = aiErrorMessage(e);
    } finally {
      running = false;
    }
  }

  // A new photo clears the old answer; with `auto` it is asked right away.
  $effect(() => {
    const current = file;
    const go = auto && ready;
    untrack(() => {
      if (current === asked) return;
      message = '';
      failed = false;
      if (go && current) void run();
    });
  });
</script>

{#if ready && file}
  <button
    type="button"
    class="flex w-full cursor-pointer items-center justify-between border-b border-line py-3 text-left text-accent disabled:opacity-50"
    disabled={running}
    onclick={run}
  >
    <span class="flex items-center gap-2">
      <Icon name="sparkles" size={16} />
      {running ? t('ai.fillRunning') : t('garmentForm.fillWithAi')}
    </span>
    <span class="meta">{t('ai.online')}</span>
  </button>
  {#if message}
    <p
      class="mt-2 text-xs {failed ? 'text-danger' : 'text-muted'}"
      role={failed ? 'alert' : 'status'}
    >
      {message}
    </p>
  {/if}
{/if}
