<script lang="ts">
  import { t } from '#lib/i18n/index.svelte.ts';
  import type { CutoutMode } from './labels.ts';

  let {
    value = $bindable(),
    allowNone = false
  }: {
    /** `null` keeps the photo as it is (only when `allowNone`). */
    value: CutoutMode | null;
    allowNone?: boolean;
  } = $props();

  // Remembered while "No background" is chosen, so going back to "Garment only" keeps the part.
  let part = $state<'upper' | 'lower' | 'full'>('upper');
  const garment = $derived(value !== null && value !== 'subject');

  $effect(() => {
    if (value && value !== 'subject') part = value;
  });
</script>

<div class="words">
  {#if allowNone}
    <button type="button" aria-pressed={value === null} onclick={() => (value = null)}>
      {t('cutout.keep')}
    </button>
  {/if}
  <button type="button" aria-pressed={value === 'subject'} onclick={() => (value = 'subject')}>
    {t('photo.noBackground')}
  </button>
  <button type="button" aria-pressed={garment} onclick={() => (value = part)}>
    {t('photo.garmentOnly')}
  </button>
</div>
{#if garment}
  <div class="words" role="group" aria-label={t('photo.part')}>
    {#each ['upper', 'lower', 'full'] as const as p (p)}
      <button type="button" aria-pressed={value === p} onclick={() => (value = p)}>
        {t(`photo.part.${p}`)}
      </button>
    {/each}
  </div>
  <p class="meta">{t('photo.partNote')}</p>
{/if}
