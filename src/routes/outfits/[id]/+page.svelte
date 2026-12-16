<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { appPath } from '#lib/paths.ts';
  import { garmentLabel } from '#lib/garments/label.ts';
  import { garments, loadGarments } from '#lib/garments/store.svelte.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import type { TranslationKey } from '#lib/i18n/translations.ts';
  import FlatLay from '#lib/outfits/FlatLay.svelte';
  import OutfitSheet from '#lib/outfits/OutfitSheet.svelte';
  import { deleteOutfit, loadOutfit, setOutfitFavorite } from '#lib/outfits/store.svelte.ts';
  import type { Outfit } from '#lib/outfits/types.ts';
  import { photoUrl } from '#lib/photos/index.ts';
  import { askConfirm } from '#lib/ui/confirm.svelte.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import TopBar from '#lib/ui/TopBar.svelte';

  let outfit = $state<Outfit>();
  let loading = $state(true);
  let error = $state<string | null>(null);
  let editing = $state(false);
  let photo = $state<string>();

  const byId = $derived(new Map(garments.list.map((g) => [g.id, g])));
  const pieces = $derived(outfit?.garmentIds.flatMap((id) => byId.get(id) ?? []) ?? []);
  const trying = $derived(pieces.some((g) => g.place === 'trying'));

  async function load(id: string) {
    loading = true;
    error = null;
    try {
      await loadGarments();
      outfit = await loadOutfit(id);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    void load(page.params.id!);
  });

  $effect(() => {
    const name = outfit?.imagePath;
    photo = undefined;
    if (!name) return;
    let current = true;
    void photoUrl(name).then((u) => {
      if (current) photo = u;
    });
    return () => (current = false);
  });

  async function favorite(o: Outfit) {
    try {
      await setOutfitFavorite(o.id, !o.favorite);
      outfit = await loadOutfit(o.id);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  async function remove(o: Outfit) {
    const confirmed = await askConfirm({
      title: t('outfits.deleteTitle'),
      message: `"${o.name}" ${t('outfits.deleteMessage')}`,
      confirmLabel: t('common.delete'),
      danger: true
    });
    if (!confirmed) return;
    try {
      await deleteOutfit(o.id);
      void goto(appPath('/outfits'), { replaceState: true });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  async function saved(id: string) {
    editing = false;
    outfit = await loadOutfit(id);
  }
</script>

<svelte:head><title>{outfit?.name ?? t('outfits.title')} · Sabel</title></svelte:head>

<TopBar fallback="/outfits">
  {#if outfit}
    {@const o = outfit}
    <button
      type="button"
      class="flex h-11 w-11 cursor-pointer items-center justify-center {o.favorite
        ? 'text-accent'
        : 'text-ink'}"
      aria-label={o.favorite ? t('outfits.unfavoriteAria') : t('outfits.favoriteAria')}
      aria-pressed={o.favorite}
      onclick={() => favorite(o)}
    >
      <Icon name="star" size={20} filled={o.favorite} />
    </button>
    <button
      type="button"
      class="flex h-11 w-11 cursor-pointer items-center justify-center text-ink"
      aria-label={t('common.edit')}
      onclick={() => (editing = true)}
    >
      <Icon name="pencil" size={19} />
    </button>
    <button
      type="button"
      class="flex h-11 w-11 cursor-pointer items-center justify-center text-danger"
      aria-label={t('outfits.deleteAria')}
      onclick={() => remove(o)}
    >
      <Icon name="trash" size={19} />
    </button>
  {/if}
</TopBar>

{#if loading}
  <p class="py-16 text-center text-sm text-muted">{t('common.loading')}</p>
{:else if error}
  <p class="py-16 text-center text-sm text-danger">{error}</p>
{:else if outfit}
  {@const o = outfit}
  <div class="max-w-xl">
    {#if o.imagePath}
      <div class="mb-5 flex max-h-96 items-center justify-center overflow-hidden rounded-md">
        {#if photo}<img src={photo} alt={o.name} class="max-h-96 w-full object-contain" />{/if}
      </div>
    {:else}
      <div class="mb-4 aspect-square w-full"><FlatLay garments={pieces} /></div>
    {/if}

    <h1>{o.name}</h1>
    <p class="meta mt-1">
      {#if o.season}{t(`season.${o.season}` as TranslationKey)} ·
      {/if}{#if o.occasion}{t(`occasion.${o.occasion}` as TranslationKey)} ·
      {/if}{pieces.length}
      {t(pieces.length === 1 ? 'garments.singular' : 'garments.plural')}
    </p>
    {#if trying}<p class="mt-1 text-xs text-muted">{t('outfits.unownedHint')}</p>{/if}
    {#if o.notes}<p class="mt-3 text-sm whitespace-pre-line text-muted">{o.notes}</p>{/if}

    {#if pieces.length === 0}
      <p class="mt-5 text-sm text-muted">{t('outfits.noGarmentsLinked')}</p>
    {:else}
      <ul class="rows mt-5" aria-label={t('outfits.garmentsInOutfit')}>
        {#each pieces as g (g.id)}
          <li>
            <a href={appPath(`/wardrobe/${g.id}`)} class="tag-row">
              <span class="min-w-0 truncate">{garmentLabel(g, t)}</span>
              <span class="flex shrink-0 items-center gap-2">
                {#if g.place === 'trying' || g.place === 'gone'}
                  <span class="meta">{t(`place.${g.place}`)}</span>
                {/if}
                <span class="rotate-180 text-faint"><Icon name="chevron-left" size={14} /></span>
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  <OutfitSheet open={editing} outfit={o} onclosed={() => (editing = false)} onsaved={saved} />
{/if}
