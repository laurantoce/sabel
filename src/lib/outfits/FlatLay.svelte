<script lang="ts">
  import { garmentLabel } from '#lib/garments/label.ts';
  import type { Garment } from '#lib/garments/types.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import { isCutOut } from '#lib/photos/cutout.ts';
  import { photoUrl } from '#lib/photos/index.ts';
  import { layOrder, layoutFor } from './flat-lay.ts';

  /** The pieces of an outfit composed together, as if laid out on a bed. The parent gives it a
   *  size. Overlapping only when every piece is a cut-out (see `isCutOut`). */
  let { garments }: { garments: Garment[] } = $props();

  let loaded = $state.raw<Record<string, { url: string | undefined; cutOut: boolean }>>({});

  const pieces = $derived(layOrder(garments));
  // Wait for the photos so the layout does not jump from the grid to the overlap.
  const ready = $derived(pieces.every((g) => !g.imagePath || g.imagePath in loaded));
  const spots = $derived(
    layoutFor(
      pieces.length,
      pieces.every((g) => g.imagePath && loaded[g.imagePath]?.cutOut && loaded[g.imagePath]?.url)
    )
  );

  $effect(() => {
    let current = true;
    for (const name of new Set(garments.map((g) => g.imagePath))) {
      if (!name || name in loaded) continue;
      void Promise.all([photoUrl(name), isCutOut(name)]).then(([url, cutOut]) => {
        if (current) loaded = { ...loaded, [name]: { url, cutOut } };
      });
    }
    return () => (current = false);
  });

  const urlOf = (g: Garment) => (g.imagePath ? loaded[g.imagePath]?.url : undefined);
</script>

<div
  class="relative block h-full w-full overflow-hidden rounded-sm bg-lay"
  data-testid="flat-lay"
  data-layout={ready ? (spots ? 'overlap' : 'grid') : 'loading'}
>
  {#if ready}
    {#if spots}
      {#each pieces as piece, i (piece.id)}
        <img
          src={urlOf(piece)}
          alt={garmentLabel(piece, t)}
          class="absolute object-contain drop-shadow-[0_2px_6px_rgb(0_0_0/0.18)]"
          style:left="{spots[i][0]}%"
          style:top="{spots[i][1]}%"
          style:width="{spots[i][2]}%"
          style:height="{spots[i][3]}%"
          style:rotate="{spots[i][4]}deg"
        />
      {/each}
    {:else}
      <div class="grid h-full auto-rows-fr gap-1 p-2" class:grid-cols-2={pieces.length > 1}>
        {#each pieces as piece (piece.id)}
          <span class="flex min-h-0 items-center justify-center">
            {#if urlOf(piece)}
              <img
                src={urlOf(piece)}
                alt={garmentLabel(piece, t)}
                class="h-full w-full object-contain"
              />
            {:else}
              <span
                class="swatch-dot !h-10 !w-10"
                style:background-color={piece.colorHex || '#c8c4be'}
                title={garmentLabel(piece, t)}
              ></span>
            {/if}
          </span>
        {/each}
      </div>
    {/if}
  {/if}
</div>
