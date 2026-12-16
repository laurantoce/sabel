<script lang="ts">
  import { goto } from '$app/navigation';
  import { appPath } from '#lib/paths.ts';
  import { isReady, type AiConfig } from '#lib/ai/config.ts';
  import { loadAiConfig } from '#lib/ai/store.ts';
  import { page } from '$app/state';
  import { garments, loadGarments } from '#lib/garments/store.svelte.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import OutfitCard from '#lib/outfits/OutfitCard.svelte';
  import OutfitSheet from '#lib/outfits/OutfitSheet.svelte';
  import { loadOutfits, outfits } from '#lib/outfits/store.svelte.ts';
  import Icon from '#lib/ui/Icon.svelte';

  // The + in the bottom bar adds `?adding=1`.
  const adding = $derived(page.url.searchParams.get('adding') === '1');
  const byId = $derived(new Map(garments.list.map((g) => [g.id, g])));

  const closeSheet = () => goto(page.url.pathname, { replaceState: true });

  let ai = $state<AiConfig>();

  $effect(() => {
    void loadAiConfig().then((c) => (ai = c));
    void loadGarments();
    void loadOutfits();
  });
</script>

<svelte:head><title>{t('outfits.title')} · Sabel</title></svelte:head>

<header
  class="-mx-4 flex items-end justify-between gap-3 border-b border-ink px-4 pb-3 sm:-mx-8 sm:px-8"
>
  <h1>{t('outfits.title')}</h1>
  <p class="meta ml-auto pb-1.5">{outfits.list.length} {t('outfits.count')}</p>
  <button
    type="button"
    class="hidden min-h-11 cursor-pointer items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-on-accent md:inline-flex"
    onclick={() => goto('?adding=1')}
  >
    <Icon name="plus" size={16} />
    {t('outfits.new')}
  </button>
</header>

<!-- The stylist is online: it only opens when a provider is set up, and says so when not. -->
{#if ai}
  {#if isReady(ai)}
    <a
      href={appPath('/ai')}
      class="flex min-h-12 items-center justify-between gap-3 border-b border-line py-3 text-accent"
    >
      <span class="flex items-center gap-2"><Icon name="sparkles" size={16} />{t('ai.ask')}</span>
      <span class="meta">{t('ai.online')} · {t('outfits.pastSuggestions')}</span>
    </a>
  {:else}
    <div class="flex min-h-12 items-center justify-between gap-3 border-b border-line py-3">
      <span class="text-sm text-muted">{t('ai.needsSetup')}</span>
      <a href={appPath('/profile/settings')} class="shrink-0 font-medium text-accent underline">
        {t('ai.setUp')}
      </a>
    </div>
  {/if}
{/if}

{#if !outfits.loaded || !garments.loaded}
  <p class="py-16 text-center text-sm text-muted">{t('common.loading')}</p>
{:else if outfits.error}
  <p class="py-16 text-center text-sm text-danger">{outfits.error}</p>
{:else if outfits.list.length === 0}
  <div class="mx-auto max-w-xs py-20 text-center">
    <p class="font-serif text-2xl italic">{t('outfits.emptyTitle')}</p>
    <p class="mt-2 text-sm text-muted">{t('outfits.emptyBodyLocal')}</p>
  </div>
{:else}
  <div class="ruled mt-4">
    <div class="ruled-grid">
      {#each outfits.list as o (o.id)}
        <OutfitCard
          outfit={o}
          garments={o.garmentIds.flatMap((id) => byId.get(id) ?? [])}
          onopen={() => goto(appPath(`/outfits/${o.id}`))}
        />
      {/each}
    </div>
  </div>
{/if}

<OutfitSheet open={adding} onclosed={closeSheet} onsaved={closeSheet} />
