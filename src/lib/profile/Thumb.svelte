<script lang="ts">
  import { photoUrl } from '#lib/photos/index.ts';
  import type { Garment } from '#lib/garments/types.ts';

  /** A garment on its tile: the photo, or its color when there is none. The parent sizes it. */
  let { garment, class: className = '' }: { garment: Garment; class?: string } = $props();

  let url = $state<string>();

  $effect(() => {
    const name = garment.imagePath;
    url = undefined;
    if (!name) return;
    let current = true;
    void photoUrl(name).then((u) => {
      if (current) url = u;
    });
    return () => (current = false);
  });
</script>

<div class="flex items-center justify-center overflow-hidden rounded-sm bg-tile {className}">
  {#if url}
    <img src={url} alt="" class="h-full w-full object-contain p-1" />
  {:else if !garment.imagePath}
    <span
      class="swatch-dot !aspect-square !h-auto !w-1/3"
      style:background-color={garment.colorHex || '#c8c4be'}
    ></span>
  {/if}
</div>
