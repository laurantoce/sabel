<script lang="ts">
  import type { Garment } from '#lib/garments/types.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import type { TranslationKey } from '#lib/i18n/translations.ts';
  import { photoUrl } from '#lib/photos/index.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import FlatLay from './FlatLay.svelte';
  import type { Outfit } from './types.ts';

  let { outfit, garments, onopen }: { outfit: Outfit; garments: Garment[]; onopen: () => void } =
    $props();

  let photo = $state<string>();
  $effect(() => {
    const name = outfit.imagePath;
    photo = undefined;
    if (!name) return;
    let current = true;
    void photoUrl(name).then((u) => {
      if (current) photo = u;
    });
    return () => (current = false);
  });

  const badge = $derived(
    [
      outfit.season ? t(`season.${outfit.season}` as TranslationKey) : null,
      outfit.occasion ? t(`occasion.${outfit.occasion}` as TranslationKey) : null
    ]
      .filter(Boolean)
      .join(' · ')
  );
  const trying = $derived(garments.some((g) => g.place === 'trying'));
</script>

<button
  type="button"
  onclick={onopen}
  class="flex w-full min-w-0 cursor-pointer flex-col text-left"
>
  <div class="relative aspect-[3/4] w-full overflow-hidden rounded-sm">
    {#if outfit.imagePath}
      {#if photo}<img src={photo} alt={outfit.name} class="h-full w-full object-cover" />{/if}
    {:else}
      <FlatLay {garments} />
    {/if}
    {#if outfit.favorite}
      <span class="absolute top-2 right-2 rounded-sm bg-surface p-1.5 text-ink">
        <Icon name="star" size={13} />
      </span>
    {/if}
  </div>
  <span class="mt-2 w-full truncate font-serif text-lg leading-tight">{outfit.name}</span>
  <span class="meta w-full truncate">
    {badge ||
      `${garments.length} ${t(garments.length === 1 ? 'garments.singular' : 'garments.plural')}`}
    {#if trying}· {t('garments.tryingOut')}{/if}
  </span>
</button>
