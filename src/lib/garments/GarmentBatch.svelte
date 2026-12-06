<script lang="ts">
  import CutoutChoice from '#lib/cutout/CutoutChoice.svelte';
  import type { CutoutMode } from '#lib/cutout/index.ts';
  import { onMount } from 'svelte';
  import { isReady } from '#lib/ai/config.ts';
  import { loadAiConfig } from '#lib/ai/store.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import type { ViewHost } from '#lib/ui/FieldRow.svelte';
  import Icon from '#lib/ui/Icon.svelte';
  import GarmentForm from './GarmentForm.svelte';
  import type { GarmentInput, GarmentPlace } from './types.ts';

  let {
    sheet,
    files,
    place = 'wardrobe',
    onsave,
    onfinished
  }: {
    sheet: ViewHost | undefined;
    files: File[];
    /** Where the new pieces go. */
    place?: GarmentPlace;
    /** Saves one piece; throws to stay on the current photo. */
    onsave: (input: GarmentInput) => Promise<void>;
    /** The last photo was saved or skipped. */
    onfinished: () => void;
  } = $props();

  let index = $state(0);
  // What is chosen once for the whole batch before Start; each choice is one block below.
  let started = $state(false);
  let cutout = $state<CutoutMode | null>(null);

  // The AI block of the start step shows only when a provider is set up.
  let aiAvailable = $state<boolean>();
  let useAi = $state(true);

  onMount(() => {
    void loadAiConfig().then(
      (c) => (aiAvailable = isReady(c)),
      () => (aiAvailable = false)
    );
  });

  function next() {
    if (index + 1 >= files.length) onfinished();
    else index++;
  }

  async function save(input: GarmentInput) {
    await onsave(input);
    next();
  }
</script>

{#if !started}
  <!-- Choices made once for every photo, then Start. -->
  <p class="meta">{files.length} {t('batch.photos')}</p>
  <section class="mt-4 flex flex-col gap-1">
    <h3 class="meta">{t('photo.background')}</h3>
    <CutoutChoice bind:value={cutout} allowNone />
  </section>
  {#if aiAvailable}
    <section class="mt-4 flex flex-col gap-1">
      <h3 class="meta">{t('batch.fillWithAi')} · {t('ai.online')}</h3>
      <div class="words">
        <button type="button" aria-pressed={useAi} onclick={() => (useAi = true)}>
          {t('batch.yes')}
        </button>
        <button type="button" aria-pressed={!useAi} onclick={() => (useAi = false)}>
          {t('batch.no')}
        </button>
      </div>
      <p class="meta">{t('ai.batchNote')}</p>
    </section>
  {/if}
  <p class="mt-4 text-xs text-muted">{t('batch.note')}</p>
  <div class="sheet-footer">
    <button
      type="button"
      class="inline-flex min-h-12 w-full cursor-pointer items-center justify-between rounded-md bg-accent px-4 font-medium text-on-accent"
      onclick={() => (started = true)}
    >
      <span>{t('batch.start')}</span>
      <Icon name="arrow-right" size={18} />
    </button>
  </div>
{:else}
  <!-- Several photos added at once, reviewed one by one: each is a form prefilled with its photo. -->
  <p class="meta">{index + 1} {t('batch.of')} {files.length}</p>
  <div class="mt-2 mb-4 h-1 overflow-hidden rounded-sm bg-line" aria-hidden="true">
    <div
      class="h-full rounded-sm bg-accent"
      style:width="{((index + 1) / files.length) * 100}%"
    ></div>
  </div>

  {#key index}
    <GarmentForm
      {sheet}
      queued
      defaultPlace={place}
      photo={files[index]}
      {cutout}
      autoAi={aiAvailable === true && useAi}
      onsave={save}
      onskip={next}
    />
  {/key}
{/if}
