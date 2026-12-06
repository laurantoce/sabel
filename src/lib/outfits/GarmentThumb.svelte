<script lang="ts">
  import type { Garment } from '#lib/garments/types.ts';
  import { photoUrl } from '#lib/photos/index.ts';

  /** A piece's photo on the tile, or its color when it has none. */
  let { garment, size = 'h-full w-full' }: { garment: Garment; size?: string } = $props();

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

{#if url}
  <img src={url} alt="" class="{size} object-contain p-1" />
{:else if !garment.imagePath}
  <span class="swatch-dot !h-8 !w-8" style:background-color={garment.colorHex || '#c8c4be'}></span>
{/if}
