<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { appPath } from '#lib/paths.ts';
  import { lang, t } from '#lib/i18n/index.svelte.ts';
  import { bagBrandKey, isBag } from '#lib/garments/bags.ts';
  import { garmentLabel } from '#lib/garments/label.ts';
  import { garments, loadGarments } from '#lib/garments/store.svelte.ts';
  import { bagBrands, ownedBagBrands } from '#lib/profile/bag-collection.ts';
  import { isOwned } from '#lib/profile/brands.ts';
  import Thumb from '#lib/profile/Thumb.svelte';
  import TopBar from '#lib/ui/TopBar.svelte';

  const bags = $derived(garments.list.filter(isBag));
  const brands = $derived(bagBrands(bags, lang.current));
  const owned = $derived(bags.filter(isOwned).length);
  const ownedBrands = $derived(ownedBagBrands(bags, lang.current).length);

  const wanted = $derived(page.url.searchParams.get('brand'));
  const active = $derived(brands.some(({ key }) => key === wanted) ? wanted : null);
  const visible = $derived(
    bags.filter((bag) => active === null || active === bagBrandKey(bag.brand))
  );

  $effect(() => {
    void loadGarments();
  });

  // Without bags there is no collection: back to the wardrobe.
  $effect(() => {
    if (garments.loaded && !garments.error && bags.length === 0) {
      void goto(appPath('/wardrobe'), { replaceState: true });
    }
  });

  const filter = (brand: string | null) =>
    goto(brand ? `?brand=${encodeURIComponent(brand)}` : page.url.pathname, {
      replaceState: true
    });
</script>

<svelte:head><title>{t('bags.collection')} · Sabel</title></svelte:head>

<TopBar fallback="/profile" />

{#if garments.error}
  <p role="alert" class="py-16 text-center text-danger">{garments.error}</p>
{:else if !garments.loaded}
  <p class="py-16 text-center text-muted">{t('common.loading')}</p>
{:else if bags.length}
  <div class="mx-auto max-w-4xl">
    <header class="mb-5">
      <h1>{t('bags.collection')}</h1>
      <!-- Same rule as the passport: only owned bags count. -->
      <p class="meta mt-2">
        {owned}
        {owned === 1 ? t('bags.singular') : t('bags.plural')}
        {#if ownedBrands}
          · {ownedBrands}
          {ownedBrands === 1 ? t('bags.brand') : t('bags.brands')}
        {/if}
      </p>
    </header>

    {#if brands.length > 1}
      <nav
        class="mb-3 flex gap-5 overflow-x-auto border-b border-line"
        aria-label={t('bags.filterBrands')}
      >
        <button
          type="button"
          class="brand-filter"
          aria-current={active === null ? 'true' : undefined}
          onclick={() => filter(null)}
        >
          {t('bags.all')}
        </button>
        {#each brands as maker (maker.key)}
          <button
            type="button"
            class="brand-filter"
            aria-current={active === maker.key ? 'true' : undefined}
            onclick={() => filter(maker.key)}
          >
            {maker.name || t('bags.noBrand')}
          </button>
        {/each}
      </nav>
    {/if}

    <ul class="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-3">
      {#each visible as bag (bag.id)}
        <li class="min-w-0">
          <a
            href={appPath(`/wardrobe/${bag.id}`)}
            class="block focus-visible:outline-2 focus-visible:outline-accent"
          >
            <div class="relative border-b-4 border-edge">
              <Thumb garment={bag} class="aspect-[5/4] !rounded-none px-3" />
              {#if bag.place === 'trying'}
                <span class="meta absolute top-1 left-1 bg-surface px-1.5 py-1">
                  {t('garments.tryingOut')}
                </span>
              {/if}
            </div>
            <p class="mt-2 px-2 font-serif text-lg leading-tight">{garmentLabel(bag, t)}</p>
            {#if bag.brand}<p class="meta mt-1 px-2">{bag.brand}</p>{/if}
          </a>
        </li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .brand-filter {
    display: inline-flex;
    min-height: 2.75rem;
    flex: 0 0 auto;
    cursor: pointer;
    align-items: center;
    border-bottom: 2px solid transparent;
    color: var(--color-muted);
    font-size: 0.875rem;
  }

  .brand-filter[aria-current='true'] {
    border-bottom-color: var(--color-accent);
    color: var(--color-accent);
  }

  .brand-filter:focus-visible {
    outline: 2px solid var(--color-accent);
    outline-offset: -2px;
  }
</style>
