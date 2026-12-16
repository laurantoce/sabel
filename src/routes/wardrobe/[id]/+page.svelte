<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { appPath } from '#lib/paths.ts';
  import { lang, t } from '#lib/i18n/index.svelte.ts';
  import type { TranslationKey } from '#lib/i18n/translations.ts';
  import { bagBrandKey, bagMaker, isBag } from '#lib/garments/bags.ts';
  import { colorTranslationKey } from '#lib/garments/colors.ts';
  import { materialLabel, subtitle, tagTitle, typeLabel } from '#lib/garments/detail.ts';
  import GarmentForm from '#lib/garments/GarmentForm.svelte';
  import { garmentLabel } from '#lib/garments/label.ts';
  import {
    bringBack,
    deleteGarment,
    leaveGarment,
    loadGarment,
    outfitCount,
    setFavorite,
    updateGarment
  } from '#lib/garments/store.svelte.ts';
  import { GONE_HOW, type Garment, type GarmentInput, type GoneHow } from '#lib/garments/types.ts';
  import { photoUrl, savePhoto } from '#lib/photos/index.ts';
  import { askConfirm } from '#lib/ui/confirm.svelte.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import Sheet from '#lib/ui/Sheet.svelte';
  import { flash } from '#lib/ui/toast.svelte.ts';
  import TopBar from '#lib/ui/TopBar.svelte';

  let garment = $state<Garment>();
  let loading = $state(true);
  let error = $state<string | null>(null);
  let url = $state<string>();
  let inOutfits = $state<number | null>(null);

  let editing = $state(false);
  let editSheet = $state<Sheet>();
  let form = $state<GarmentForm>();

  let goneOpen = $state(false);
  let goneHow = $state<GoneHow | null>(null);
  let goneOn = $state('');

  let viewer = $state<HTMLDialogElement>();
  let viewerOpen = $state(false);
  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let photoBusy = $state(false);
  let replaceInput = $state<HTMLInputElement>();
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  let panStartX = 0;
  let panStartY = 0;

  const bag = $derived(garment && isBag(garment) ? garment : null);
  const maker = $derived(bag ? bagMaker(bagBrandKey(bag.brand), lang.current) : undefined);
  const bagColor = $derived(
    bag?.colorHex && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(bag.colorHex) ? bag.colorHex : null
  );

  async function load(id: string) {
    loading = true;
    error = null;
    try {
      garment = await loadGarment(id);
      inOutfits = garment && isBag(garment) ? await outfitCount(id) : null;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      loading = false;
    }
  }

  /** Runs a write, then shows the piece as saved. */
  async function write(action: () => Promise<void>) {
    if (!garment) return;
    try {
      await action();
      garment = await loadGarment(garment.id);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  $effect(() => {
    void load(page.params.id!);
  });

  $effect(() => {
    const name = garment?.imagePath;
    url = undefined;
    if (!name) return;
    let current = true;
    void photoUrl(name).then((u) => {
      if (current) url = u;
    });
    return () => (current = false);
  });

  $effect(() => {
    if (!viewer) return;
    if (viewerOpen && !viewer.open) viewer.showModal();
    else if (!viewerOpen && viewer.open) viewer.close();
  });

  async function closeEdit() {
    if (form?.isDirty()) {
      const discard = await askConfirm({
        title: t('garments.discardNewTitle'),
        message: t('garments.discardEditMessage'),
        confirmLabel: t('common.discard'),
        danger: true
      });
      if (!discard) return;
    }
    editing = false;
  }

  async function saveEdit(g: Garment, input: GarmentInput) {
    try {
      await updateGarment(g.id, input);
      garment = await loadGarment(g.id);
      editing = false;
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e));
      throw e;
    }
  }

  /** The piece as the form would save it, with another photo. */
  const withPhoto = (g: Garment, imagePath: string | null): GarmentInput => ({
    name: g.name,
    category: g.category,
    subType: g.subType,
    colorHex: g.colorHex,
    colorName: g.colorName,
    brand: g.brand,
    purchaseDate: g.purchaseDate,
    purchasePrice: g.purchasePrice,
    notes: g.notes,
    material: g.material,
    imagePath
  });

  /** Replaces or removes the photo from the viewer; the old file goes once nothing uses it. */
  async function changePhoto(g: Garment, file: File | null) {
    photoBusy = true;
    try {
      let name: string | null = null;
      if (file) {
        try {
          name = await savePhoto(file);
        } catch {
          flash(t('photo.uploadFailed'));
          return;
        }
      }
      await updateGarment(g.id, withPhoto(g, name));
      garment = await loadGarment(g.id);
      zoom = 1;
      panX = panY = 0;
      if (!file) viewerOpen = false;
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e));
    } finally {
      photoBusy = false;
    }
  }

  function replacePhoto(g: Garment, input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ''; // so the same file can be picked again
    if (file) void changePhoto(g, file);
  }

  async function deletePhoto(g: Garment) {
    const confirmed = await askConfirm({
      title: t('photo.deleteTitle'),
      message: t('photo.deleteMessage'),
      confirmLabel: t('common.delete'),
      danger: true
    });
    if (confirmed) await changePhoto(g, null);
  }

  function openGone() {
    goneHow = null;
    goneOn = new Date().toISOString().slice(0, 10);
    goneOpen = true;
  }

  async function markGone(g: Garment) {
    await write(() => leaveGarment(g.id, goneOn || null, goneHow));
    goneOpen = false;
  }

  async function remove(g: Garment) {
    const confirmed = await askConfirm({
      title: t('garments.deleteTitle'),
      message: `"${garmentLabel(g, t)}" ${t('garments.deleteMessage')}`,
      confirmLabel: t('common.delete'),
      danger: true
    });
    if (!confirmed) return;
    try {
      await deleteGarment(g.id);
      void goto(appPath('/wardrobe'), { replaceState: true });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  }

  function openViewer() {
    zoom = 1;
    panX = 0;
    panY = 0;
    viewerOpen = true;
  }

  function toggleZoom() {
    zoom = zoom === 1 ? 2 : 1;
    if (zoom === 1) panX = panY = 0;
  }

  const distance = (e: TouchEvent) =>
    Math.hypot(
      e.touches[1].clientX - e.touches[0].clientX,
      e.touches[1].clientY - e.touches[0].clientY
    );

  function pinchStart(e: TouchEvent) {
    if (e.touches.length === 2) {
      pinchStartDist = distance(e);
      pinchStartZoom = zoom;
    } else if (e.touches.length === 1) {
      panStartX = e.touches[0].clientX - panX;
      panStartY = e.touches[0].clientY - panY;
    }
  }

  function pinchMove(e: TouchEvent) {
    if (e.touches.length === 2 && pinchStartDist > 0) {
      zoom = Math.min(Math.max(pinchStartZoom * (distance(e) / pinchStartDist), 1), 3);
    } else if (e.touches.length === 1 && zoom > 1) {
      panX = e.touches[0].clientX - panStartX;
      panY = e.touches[0].clientY - panStartY;
    }
  }

  const price = (v: number) =>
    new Intl.NumberFormat(lang.current, { style: 'currency', currency: 'EUR' }).format(v);
  const day = (v: string) =>
    new Intl.DateTimeFormat(lang.current, { dateStyle: 'medium', timeZone: 'UTC' }).format(
      new Date(v)
    );
</script>

<svelte:head>
  <title>{garment ? garmentLabel(garment, t) : t('garments.title')} · Sabel</title>
</svelte:head>

<TopBar fallback="/wardrobe">
  {#if garment}
    {@const g = garment}
    <button
      type="button"
      class="flex h-11 w-11 cursor-pointer items-center justify-center {g.favorite
        ? 'text-accent'
        : 'text-ink'}"
      aria-label={g.favorite ? t('garments.unfavoriteAria') : t('garments.favoriteAria')}
      aria-pressed={g.favorite}
      onclick={() => write(() => setFavorite(g.id, !g.favorite))}
    >
      <Icon name="star" size={20} filled={g.favorite} />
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
      aria-label={t('garments.deleteAria')}
      onclick={() => remove(g)}
    >
      <Icon name="trash" size={19} />
    </button>
  {/if}
</TopBar>

{#if loading}
  <p class="py-16 text-center text-sm text-muted">{t('common.loading')}</p>
{:else if error}
  <p class="py-16 text-center text-sm text-danger">{error}</p>
{:else if garment}
  {@const g = garment}
  {#if url}
    <button
      type="button"
      class="flex max-h-80 w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-tile {bag
        ? ''
        : 'mb-6'}"
      title={t('common.openPhoto')}
      aria-label={t('common.openPhoto')}
      onclick={openViewer}
    >
      <img
        src={url}
        alt={garmentLabel(g, t)}
        class="max-h-80 w-full object-contain p-2 drop-shadow-[0_1px_4px_rgb(0_0_0/0.16)]"
      />
    </button>
  {:else if bag}
    <div class="flex h-28 items-center justify-center text-muted">
      <Icon name="bag" size={64} />
    </div>
  {/if}

  <dialog
    bind:this={viewer}
    class="m-0 h-full max-h-none w-full max-w-none bg-transparent backdrop:bg-scrim/80"
    aria-label={garmentLabel(g, t)}
    oncancel={(e) => {
      e.preventDefault();
      viewerOpen = false;
    }}
    onclose={() => (viewerOpen = false)}
  >
    {#if viewerOpen && url}
      <div class="relative flex h-full flex-col p-3">
        <button
          type="button"
          class="absolute top-6 right-6 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white"
          aria-label={t('common.closePhotoViewer')}
          onclick={() => (viewerOpen = false)}
        >
          <Icon name="x" size={18} />
        </button>
        <div
          class="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-line bg-tile p-3"
          role="presentation"
          ontouchstart={pinchStart}
          ontouchmove={pinchMove}
        >
          <img
            src={url}
            alt={garmentLabel(g, t)}
            class="max-h-full max-w-full touch-none rounded-xl object-contain"
            style:transform="translate({panX}px, {panY}px) scale({zoom})"
            ondblclick={toggleZoom}
          />
        </div>
        <div class="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-black/55 px-4 py-3">
          {#if photoBusy}
            <p class="text-sm text-white" role="status">{t('common.updatingPhoto')}</p>
          {:else}
            <p class="text-xs text-white/70">{t('common.photoActions')}</p>
            <div class="flex gap-2">
              <input
                bind:this={replaceInput}
                type="file"
                accept="image/*"
                class="hidden"
                data-testid="replace-photo-input"
                onchange={() => replaceInput && replacePhoto(g, replaceInput)}
              />
              <button
                type="button"
                class="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-edge bg-surface px-4 text-sm font-medium text-ink"
                onclick={() => replaceInput?.click()}
              >
                {t('common.replacePhoto')}
              </button>
              <button
                type="button"
                class="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-edge bg-surface px-4 text-sm font-medium text-danger"
                onclick={() => deletePhoto(g)}
              >
                {t('common.deletePhoto')}
              </button>
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </dialog>

  {#if bag}
    <svg class="bag-cord" viewBox="0 0 50 44" aria-hidden="true">
      <path
        d="M24 38 C2 27 7 3 25 3 C43 3 48 27 26 38"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
      />
    </svg>
  {/if}
  <div class={bag ? 'bag-hangtag' : 'tag max-w-xl'} style:--bag-color={bagColor}>
    <div class={bag ? 'bag-hangtag-inner' : 'tag-stitch'}>
      {#if bag}<span class="bag-eyelet" aria-hidden="true"></span>{/if}
      <div class="py-3">
        {#if maker}
          <p class="meta mb-1">
            {[maker.city ?? maker.country, maker.year].filter(Boolean).join(' · ')}
          </p>
        {/if}
        <h1>{tagTitle(g, t)}</h1>
        {#if subtitle(g, t, lang.current)}
          <p class="meta mt-1">{subtitle(g, t, lang.current)}</p>
        {/if}
      </div>

      <dl>
        {#if !bag}
          <div class="tag-row">
            <dt class="meta">{t('garmentForm.garment')}</dt>
            <dd>{typeLabel(g, t) || t(`category.${g.category}` as TranslationKey)}</dd>
          </div>
        {/if}
        {#if g.colorName || g.colorHex}
          <div class="tag-row">
            <dt class="meta">{t('garmentForm.color')}</dt>
            <dd class="flex items-center gap-2">
              {#if g.colorName}{t(colorTranslationKey(g.colorName) as TranslationKey)}{/if}
              <span class="swatch-dot" style:background-color={g.colorHex || '#c8c4be'}></span>
            </dd>
          </div>
        {/if}
        {#if g.material.length}
          <div class="tag-row">
            <dt class="meta">{t('common.material')}</dt>
            <dd class="py-2 text-right">
              {#each g.material as e (e.name)}
                <p>
                  {materialLabel(e.name, t)}
                  {#if e.pct != null}<span class="text-muted">{e.pct}%</span>{/if}
                </p>
              {/each}
            </dd>
          </div>
        {/if}
        {#if g.purchasePrice != null}
          <div class="tag-row">
            <dt class="meta">{t('garments.price')}</dt>
            <dd>{price(g.purchasePrice)}</dd>
          </div>
        {/if}
        {#if g.purchaseDate}
          <div class="tag-row">
            <dt class="meta">{t('garmentForm.date')}</dt>
            <dd>{day(g.purchaseDate)}</dd>
          </div>
        {/if}
        {#if inOutfits !== null}
          <div class="tag-row">
            <dt class="meta">{t('bags.inOutfits')}</dt>
            <dd>{inOutfits}</dd>
          </div>
        {/if}
      </dl>

      {#if g.notes}
        <p class="py-3 text-sm whitespace-pre-line text-muted">{g.notes}</p>
      {/if}
    </div>
  </div>

  <div class="mt-6 flex max-w-xl justify-center">
    {#if g.place === 'gone'}
      <button
        type="button"
        class="min-h-11 cursor-pointer text-sm font-medium text-accent"
        onclick={() => write(() => bringBack(g.id))}
      >
        {t('past.bringBack')}
      </button>
    {:else}
      <button
        type="button"
        class="min-h-11 cursor-pointer text-sm text-muted underline underline-offset-4"
        onclick={openGone}
      >
        {t('past.action')}
      </button>
    {/if}
  </div>

  <Sheet open={goneOpen} title={t('past.action')} onclosed={() => (goneOpen = false)}>
    <p class="meta">{t('past.hint')}</p>
    <div class="rows mt-3">
      <div class="py-2">
        <span class="meta">{t('past.how')}</span>
        <div class="words" role="group" aria-label={t('past.how')}>
          {#each GONE_HOW as how (how)}
            <button
              type="button"
              aria-pressed={goneHow === how}
              onclick={() => (goneHow = goneHow === how ? null : how)}
            >
              {t(`goneHow.${how}`)}
            </button>
          {/each}
        </div>
      </div>
      <label class="tag-row">
        <span class="meta">{t('past.when')}</span>
        <input type="date" class="tag-input" bind:value={goneOn} />
      </label>
    </div>
    <div class="sheet-footer">
      <button
        type="button"
        class="inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-md bg-accent px-4 font-medium text-on-accent"
        onclick={() => markGone(g)}
      >
        {t('past.confirm')}
      </button>
    </div>
  </Sheet>

  <Sheet bind:this={editSheet} open={editing} title={t('garments.editTitle')} onclosed={closeEdit}>
    {#if editing}
      <GarmentForm
        bind:this={form}
        sheet={editSheet}
        initial={g}
        onsave={(input) => saveEdit(g, input)}
      />
    {/if}
  </Sheet>
{/if}
