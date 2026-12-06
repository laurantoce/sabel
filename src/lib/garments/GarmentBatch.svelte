<script lang="ts">
  import { t } from '#lib/i18n/index.svelte.ts';
  import type { ViewHost } from '#lib/ui/FieldRow.svelte';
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

  function next() {
    if (index + 1 >= files.length) onfinished();
    else index++;
  }

  async function save(input: GarmentInput) {
    await onsave(input);
    next();
  }
</script>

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
    onsave={save}
    onskip={next}
  />
{/key}
