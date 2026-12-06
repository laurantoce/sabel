<script lang="ts">
  import { page } from '$app/state';
  import { t } from '#lib/i18n/index.svelte.ts';
  import { garmentLabel } from '#lib/garments/label.ts';
  import { loadGarment } from '#lib/garments/store.svelte.ts';
  import type { Garment } from '#lib/garments/types.ts';

  // Placeholder: the detail screen is the next task.
  let garment = $state<Garment>();

  $effect(() => {
    const id = page.params.id!;
    void loadGarment(id).then((g) => (garment = g));
  });
</script>

<svelte:head>
  <title>{garment ? garmentLabel(garment, t) : t('garments.title')} · Sabel</title>
</svelte:head>

{#if garment}
  <h1>{garmentLabel(garment, t)}</h1>
{:else}
  <p class="py-16 text-center text-sm text-muted">{t('common.loading')}</p>
{/if}
