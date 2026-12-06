<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '#lib/i18n/index.svelte.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import { isReady } from './config.ts';
  import { aiErrorMessage } from './errors.ts';
  import { loadAiConfig } from './store.ts';

  let { onmatched }: { onmatched: (garmentIds: string[]) => void } = $props();

  let ready = $state(false);
  let running = $state(false);
  let message = $state('');
  let failed = $state(false);
  let input = $state<HTMLInputElement>();

  onMount(() => {
    void loadAiConfig().then(
      (c) => (ready = isReady(c)),
      () => (ready = false)
    );
  });

  async function match() {
    const file = input?.files?.[0];
    if (input) input.value = '';
    if (!file) return;
    running = true;
    failed = false;
    message = '';
    try {
      const { analyzeOutfitPhoto } = await import('./service.ts');
      const result = await analyzeOutfitPhoto(file);
      const n = result.garmentIds.length;
      if (n) onmatched(result.garmentIds);
      message =
        n === 0
          ? t('ai.matchedNone')
          : n === 1
            ? t('ai.matchedOne')
            : t('ai.matched').replace('{count}', String(n));
      if (result.unmatched.length) {
        message += ' ' + t('ai.unmatched').replace('{list}', result.unmatched.join(', '));
      }
    } catch (e) {
      failed = true;
      message = aiErrorMessage(e);
    } finally {
      running = false;
    }
  }
</script>

{#if ready}
  <input
    bind:this={input}
    type="file"
    accept="image/*"
    class="hidden"
    data-testid="ai-outfit-photo"
    onchange={match}
  />
  <div class="border-b border-line">
    <button
      type="button"
      class="flex w-full cursor-pointer items-center justify-between py-3 text-left text-accent disabled:opacity-50"
      disabled={running}
      onclick={() => input?.click()}
    >
      <span class="flex items-center gap-2">
        <Icon name="sparkles" size={16} />
        {running ? t('ai.fillRunning') : t('ai.matchPhoto')}
      </span>
      <span class="meta">{t('ai.online')}</span>
    </button>
    {#if message}
      <p
        class="pb-3 text-xs {failed ? 'text-danger' : 'text-muted'}"
        role={failed ? 'alert' : 'status'}
      >
        {message}
      </p>
    {/if}
  </div>
{/if}
