<script lang="ts">
  import { t } from '#lib/i18n/index.svelte.ts';
  import { photoUrl } from '#lib/photos/index.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import { garmentLabel } from './label.ts';
  import type { Garment } from './types.ts';

  let {
    garment,
    compact = false,
    note = '',
    onopen
  }: { garment: Garment; compact?: boolean; note?: string; onopen: () => void } = $props();

  let url = $state<string>();
  let near = $state(false);

  // The photo is read from the device only once the card is close to the screen.
  function watch(el: HTMLElement) {
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          near = true;
          io.disconnect();
        }
      },
      { rootMargin: '300px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }

  $effect(() => {
    const name = garment.imagePath;
    url = undefined;
    if (!near || !name) return;
    let current = true;
    void photoUrl(name).then((u) => {
      if (current) url = u;
    });
    return () => (current = false);
  });

  const label = $derived(garmentLabel(garment, t));
  const gone = $derived(garment.place === 'gone');
</script>

<button
  type="button"
  onclick={onopen}
  class="flex w-full min-w-0 cursor-pointer flex-col text-left"
>
  <div
    {@attach watch}
    class="relative aspect-[4/5] w-full overflow-hidden rounded-sm bg-tile"
    class:opacity-55={gone}
    class:grayscale={gone}
  >
    {#if url}
      <img
        src={url}
        alt={label}
        class="h-full w-full object-contain p-2 drop-shadow-[0_1px_4px_rgb(0_0_0/0.16)]"
      />
    {:else if !garment.imagePath}
      <div
        class="flex h-full flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-line text-on-tile"
      >
        <Icon name="shirt" size={28} />
        <span class="meta !text-on-tile">{t('garments.noPhoto')}</span>
      </div>
    {/if}
    {#if garment.place === 'trying' && !compact}
      <span class="meta absolute top-2 left-2 rounded-sm bg-surface px-2 py-1 !text-ink">
        {t('garments.tryingOut')}
      </span>
    {/if}
    {#if garment.favorite}
      <span class="absolute top-2 right-2 text-on-tile"><Icon name="star" size={14} /></span>
    {/if}
  </div>
  {#if compact}
    <!-- In a typed section the type is the heading: show what tells pieces apart. -->
    {#if garment.name || garment.brand}
      <span class="mt-2 w-full truncate font-serif text-base leading-tight">
        {garment.name || garment.brand}
      </span>
    {/if}
  {:else}
    <span class="mt-2 w-full truncate font-serif text-lg leading-tight">{label}</span>
    {#if garment.brand}<span class="meta w-full truncate">{garment.brand}</span>{/if}
  {/if}
  {#if note}<span class="meta w-full leading-snug">{note}</span>{/if}
</button>
