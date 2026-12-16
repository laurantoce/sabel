<script lang="ts">
  import { lang, t } from '#lib/i18n/index.svelte.ts';
  import { appPath } from '#lib/paths.ts';
  import type { TranslationKey } from '#lib/i18n/translations.ts';
  import { colorTranslationKey } from '#lib/garments/colors.ts';
  import { formatDuration } from '#lib/garments/duration.ts';
  import { findGarmentType, garmentTypeKey } from '#lib/garments/garment-types.ts';
  import { garmentLabel } from '#lib/garments/label.ts';
  import { garments, loadGarments } from '#lib/garments/store.svelte.ts';
  import type { Garment } from '#lib/garments/types.ts';
  import { brandStats, type BrandStats } from '#lib/profile/brands.ts';
  import { countOutfits, loadOutfitCounts } from '#lib/profile/data.ts';
  import Thumb from '#lib/profile/Thumb.svelte';
  import { wardrobeUsage } from '#lib/profile/usage.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import Sheet from '#lib/ui/Sheet.svelte';
  import TopBar from '#lib/ui/TopBar.svelte';

  let counts = $state<Map<string, number>>();
  let outfitTotal = $state<number>();
  let failure = $state<string>();
  let allUnusedOpen = $state(false);
  let allBrandsOpen = $state(false);
  let comparing = $state<string | null>(null);

  const loaded = $derived(garments.loaded && counts !== undefined);
  const usage = $derived(wardrobeUsage(garments.list, counts ?? new Map()));
  const brands = $derived(brandStats(garments.list));
  const duplicates = $derived(
    usage.duplicates
      .slice(0, 3)
      .map((group) => ({ ...group, label: lookAlikeLabel(group.pieces[0]) }))
  );
  const compared = $derived(duplicates.find((group) => group.key === comparing));

  $effect(() => {
    void loadGarments();
    Promise.all([loadOutfitCounts(), countOutfits()]).then(
      ([c, n]) => {
        counts = c;
        outfitTotal = n;
      },
      (e) => (failure = e instanceof Error ? e.message : String(e))
    );
  });

  const money = (value: number) =>
    new Intl.NumberFormat(lang.current, {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0
    }).format(value);

  function lookAlikeLabel(garment: Garment): string {
    const type = findGarmentType(garment.subType);
    const kind = type ? t(garmentTypeKey(type.type)) : garment.subType;
    const color = t(colorTranslationKey(garment.colorName!) as TranslationKey);
    return `${kind} · ${color.toLowerCase()}`;
  }
</script>

{#snippet brandRow(brand: BrandStats)}
  <li>
    <a
      href={appPath(
        `/wardrobe?brand=${encodeURIComponent(brand.name)}${brand.owned ? '' : '&place=gone'}`
      )}
      class="flex min-h-14 items-center justify-between gap-3 py-2 focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span class="min-w-0 truncate">{brand.name}</span>
      <span class="text-right">
        {#if brand.owned}
          <span class="meta block">
            {brand.owned}
            {brand.owned === 1 ? t('brands.piece') : t('brands.pieces')}
            {#if brand.spent}· {money(brand.spent)}{/if}
          </span>
        {/if}
        {#if brand.gone}
          <span class="meta block">
            {brand.gone}
            {brand.gone === 1 ? t('brands.goneOne') : t('brands.goneMany')}
            {#if brand.averageKeptDays !== null}
              · {t('brands.kept')} {formatDuration(brand.averageKeptDays, lang.current)}
            {/if}
          </span>
        {/if}
      </span>
    </a>
  </li>
{/snippet}

<svelte:head><title>{t('profile.numbers')} · Sabel</title></svelte:head>

<TopBar fallback="/profile" />

<div class="mx-auto max-w-xl">
  <h1>{t('profile.numbers')}</h1>

  {#if garments.error || failure}
    <p role="alert" class="py-12 text-center text-sm text-danger">{garments.error ?? failure}</p>
  {:else if !loaded}
    <p role="status" class="py-12 text-center text-sm text-muted">{t('common.loading')}</p>
  {:else}
    {#if !usage.total}
      <a
        href={appPath('/wardrobe?adding=1')}
        class="block py-12 text-center font-medium text-accent"
      >
        {t('numbers.empty')}
      </a>
    {:else if !outfitTotal}
      <a
        href={appPath('/outfits?adding=1')}
        class="block py-12 text-center font-medium text-accent"
      >
        {t('numbers.noOutfits')}
      </a>
    {:else}
      <section class="mt-3">
        <p class="flex items-baseline gap-2.5 font-serif italic">
          <span class="text-7xl leading-none">{usage.used}</span>
          <span class="text-2xl text-muted">{t('numbers.of')} {usage.total}</span>
        </p>
        <p>{usage.used === 1 ? t('numbers.usedOne') : t('numbers.usedMany')}</p>
        <div class="mt-3 h-0.5 bg-line" aria-hidden="true">
          <div class="h-full bg-ink" style:width="{(usage.used / usage.total) * 100}%"></div>
        </div>
        <p class="meta mt-2">{t('numbers.note')}</p>
      </section>

      {#if usage.versatile.length}
        <section class="mt-8">
          <h2 class="meta border-b border-ink pb-1.5">{t('numbers.versatile')}</h2>
          <ul class="rows !border-t-0">
            {#each usage.versatile as entry (entry.garment.id)}
              <li>
                <a
                  href={appPath(`/wardrobe/${entry.garment.id}`)}
                  class="flex min-h-14 items-center gap-3 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Thumb garment={entry.garment} class="h-11 w-11 shrink-0" />
                  <span class="min-w-0 flex-1 truncate">{garmentLabel(entry.garment, t)}</span>
                  <span class="meta">
                    {entry.count}
                    {entry.count === 1 ? t('numbers.outfit') : t('numbers.outfits')}
                  </span>
                </a>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if usage.unused.length}
        <section class="mt-8">
          <div class="flex items-center justify-between gap-3 border-b border-ink">
            <h2 class="meta">{t('numbers.never')}</h2>
            <button
              type="button"
              class="meta min-h-11 cursor-pointer !text-accent focus-visible:outline-2 focus-visible:outline-accent"
              onclick={() => (allUnusedOpen = true)}
            >
              {t('numbers.seeAll')}
              {usage.unused.length}
            </button>
          </div>
          <ul class="mt-2 grid grid-cols-4 gap-1">
            {#each usage.unused.slice(0, 4) as piece (piece.id)}
              <li>
                <a
                  href={appPath(`/wardrobe/${piece.id}`)}
                  class="block"
                  aria-label={garmentLabel(piece, t)}
                >
                  <Thumb garment={piece} class="aspect-square" />
                </a>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if duplicates.length}
        <section class="mt-8">
          <h2 class="meta border-b border-ink pb-1.5">{t('numbers.lookAlikes')}</h2>
          <div class="rows !border-t-0">
            {#each duplicates as group (group.key)}
              <button
                type="button"
                class="flex min-h-14 w-full cursor-pointer items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-accent"
                onclick={() => (comparing = group.key)}
              >
                <span class="flex shrink-0 -space-x-2">
                  {#each group.pieces.slice(0, 3) as piece (piece.id)}
                    <Thumb garment={piece} class="h-10 w-10 border border-canvas" />
                  {/each}
                </span>
                <span class="min-w-0 flex-1 truncate">{group.label}</span>
                <span class="meta">{group.pieces.length}</span>
                <span class="shrink-0 rotate-180 text-accent">
                  <Icon name="chevron-left" size={14} />
                </span>
              </button>
            {/each}
          </div>
        </section>
      {/if}
    {/if}

    {#if brands.length}
      <section class="mt-8">
        <div class="flex items-center justify-between gap-3 border-b border-ink">
          <h2 class="meta min-h-11 content-center">{t('brands.title')}</h2>
          {#if brands.length > 5}
            <button
              type="button"
              class="meta min-h-11 cursor-pointer !text-accent focus-visible:outline-2 focus-visible:outline-accent"
              onclick={() => (allBrandsOpen = true)}
            >
              {t('brands.seeAll')}
              {brands.length}
            </button>
          {/if}
        </div>
        <ul class="rows !border-t-0">
          {#each brands.slice(0, 5) as brand (brand.name)}
            {@render brandRow(brand)}
          {/each}
        </ul>
      </section>
    {/if}

    <a
      href={appPath('/profile/numbers/charts')}
      class="mt-8 flex min-h-12 items-center justify-between gap-3 border-y border-line"
    >
      {t('numbers.charts')}
      <span class="rotate-180 text-accent"><Icon name="chevron-left" size={14} /></span>
    </a>
  {/if}
</div>

<Sheet open={allUnusedOpen} title={t('numbers.never')} onclosed={() => (allUnusedOpen = false)}>
  <ul class="grid grid-cols-3 gap-3">
    {#each usage.unused as piece (piece.id)}
      <li class="min-w-0">
        <a
          href={appPath(`/wardrobe/${piece.id}`)}
          class="block focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Thumb garment={piece} class="aspect-square" />
          <p class="mt-1 truncate text-xs">{garmentLabel(piece, t)}</p>
        </a>
      </li>
    {/each}
  </ul>
</Sheet>

<Sheet open={!!compared} title={compared?.label ?? ''} onclosed={() => (comparing = null)}>
  {#if compared}
    <p class="meta mb-3">{t('numbers.compare')}</p>
    <ul class="grid grid-cols-2 gap-3">
      {#each compared.pieces as piece (piece.id)}
        <li class="min-w-0">
          <a
            href={appPath(`/wardrobe/${piece.id}`)}
            class="block focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Thumb garment={piece} class="aspect-square" />
            <p class="mt-1.5 truncate text-sm">{piece.name || piece.brand}</p>
            {#if piece.name && piece.brand}<p class="meta">{piece.brand}</p>{/if}
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</Sheet>

<Sheet open={allBrandsOpen} title={t('brands.title')} onclosed={() => (allBrandsOpen = false)}>
  <ul class="rows">
    {#each brands as brand (brand.name)}
      {@render brandRow(brand)}
    {/each}
  </ul>
</Sheet>
