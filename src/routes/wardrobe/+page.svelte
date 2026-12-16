<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { appPath } from '#lib/paths.ts';
  import { lang, t } from '#lib/i18n/index.svelte.ts';
  import type { TranslationKey } from '#lib/i18n/translations.ts';
  import { colorTranslationKey } from '#lib/garments/colors.ts';
  import { closetColors, closetSections, type ClosetSection } from '#lib/garments/closet-order.ts';
  import { formatDuration } from '#lib/garments/duration.ts';
  import { inCategory, inPlace, parsePlace, placeCounts } from '#lib/garments/filter.ts';
  import { garmentTypeKey } from '#lib/garments/garment-types.ts';
  import GarmentBatch from '#lib/garments/GarmentBatch.svelte';
  import GarmentCard from '#lib/garments/GarmentCard.svelte';
  import GarmentForm from '#lib/garments/GarmentForm.svelte';
  import { keptDays, pastSections, pastSummary } from '#lib/garments/past.ts';
  import { createGarment, garments, loadGarments } from '#lib/garments/store.svelte.ts';
  import { GARMENT_CATEGORIES, type Garment, type GarmentInput } from '#lib/garments/types.ts';
  import { askConfirm } from '#lib/ui/confirm.svelte.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import Sheet from '#lib/ui/Sheet.svelte';
  import { flash } from '#lib/ui/toast.svelte.ts';

  const categories = ['all', ...GARMENT_CATEGORIES];

  // Every filter lives in the query, so going back from a garment returns to the same view.
  const params = $derived(page.url.searchParams);
  const place = $derived(parsePlace(params.get('place')));
  const brand = $derived(params.get('brand')?.trim() || null);
  const category = $derived(params.get('category'));

  const all = $derived(garments.list);
  const places = $derived(placeCounts(all, place));
  const byCategory = $derived(inCategory(all, category));
  const here = $derived(inPlace(byCategory, place, brand));
  const colors = $derived(closetColors(here));
  // A color the current place and category do not hold is ignored.
  const color = $derived.by(() => {
    const c = params.get('color');
    return c && colors.some((option) => option.name === c) ? c : null;
  });
  const visible = $derived(here.filter((g) => !color || g.colorName === color));
  const sections = $derived(closetSections(visible));
  const past = $derived(pastSections(visible));
  const summary = $derived(pastSummary(all));

  function setParams(changes: Record<string, string | null>) {
    const next = new URLSearchParams(page.url.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    void goto(query ? `?${query}` : page.url.pathname, {
      replace: true,
      reset: false
    });
  }

  const duration = (days: number, precise = true) => formatDuration(days, lang.current, precise);

  /** "donated · 2 years" under a gone piece. */
  function pastNote(g: Garment): string {
    const days = keptDays(g);
    return [
      g.goneHow ? t(`goneHow.${g.goneHow}`) : null,
      days !== null ? duration(days, false) : null
    ]
      .filter(Boolean)
      .join(' · ');
  }

  const colorLabel = (name: string) => t(colorTranslationKey(name) as TranslationKey).toLowerCase();
  const sectionLabel = (s: ClosetSection) =>
    t(s.type ? garmentTypeKey(s.type) : (`category.${s.category}` as TranslationKey));

  $effect(() => {
    void loadGarments();
  });

  let adding = $state(false);
  let addSheet = $state<Sheet>();
  let form = $state<GarmentForm>();
  let batchFiles = $state.raw<File[] | null>(null);
  let batchAdded = 0;

  // The + button sends `?adding=1`; the sheet opens and the flag is dropped, so + works again.
  $effect(() => {
    if (!params.get('adding')) return;
    adding = true;
    batchFiles = null;
    setParams({ adding: null });
  });

  async function closeAdd() {
    if (batchFiles || form?.isDirty()) {
      const discard = await askConfirm({
        title: t('garments.discardNewTitle'),
        message: t('garments.discardNewMessage'),
        confirmLabel: t('common.discard'),
        danger: true
      });
      if (!discard) return;
    }
    adding = false;
    batchFiles = null;
  }

  async function add(input: GarmentInput) {
    try {
      await createGarment(input);
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e));
      throw e;
    }
  }

  async function addOne(input: GarmentInput) {
    await add(input);
    adding = false;
    flash(t('garments.added'));
  }

  async function addFromBatch(input: GarmentInput) {
    await add(input);
    batchAdded++;
  }

  function startBatch(files: File[]) {
    batchAdded = 0;
    batchFiles = files;
  }

  function finishBatch() {
    adding = false;
    batchFiles = null;
    if (batchAdded === 1) flash(t('garments.added'));
    else if (batchAdded > 1) flash(`${batchAdded} ${t('batch.added')}`);
  }
</script>

<svelte:head><title>{t('garments.title')} · Sabel</title></svelte:head>

<header class="mb-3 flex flex-wrap items-baseline gap-x-3">
  <h1>{t(`placeTitle.${place}`)}</h1>
  {#if places.length === 1}
    <p class="meta ml-auto">{all.length} {t('garments.count')}</p>
  {:else}
    <nav class="ml-auto flex flex-wrap justify-end gap-x-3" aria-label={t('garmentForm.place')}>
      {#each places as p (p.place)}
        {#if p.place !== place}
          <button
            type="button"
            class="meta min-h-9 cursor-pointer px-1 hover:!text-accent focus-visible:outline-2 focus-visible:outline-accent"
            onclick={() =>
              setParams({ place: p.place === 'wardrobe' ? null : p.place, color: null })}
          >
            {t(`place.${p.place}`)}
            {p.count}
          </button>
        {/if}
      {/each}
    </nav>
  {/if}
</header>

<div class="-mx-4 flex items-center gap-2 border-b border-ink px-4 sm:-mx-8 sm:px-8">
  <div class="flex min-w-0 flex-1 [scrollbar-width:none] gap-5 overflow-x-auto">
    {#each categories as c (c)}
      {@const active = (category ?? 'all') === c}
      <button
        type="button"
        onclick={() => setParams({ category: c === 'all' ? null : c })}
        aria-pressed={active}
        class="meta h-11 shrink-0 cursor-pointer border-b-2 transition-colors {active
          ? 'border-accent !text-accent'
          : 'border-transparent'}"
      >
        {c === 'all' ? t('common.all') : t(`category.${c}` as TranslationKey)}
      </button>
    {/each}
  </div>
</div>

{#if brand}
  <!-- Opened from a brand in the numbers: that brand only, until cleared. -->
  <div
    class="-mx-4 flex items-center justify-end gap-2 border-b border-line py-2 pr-1 pl-4 sm:-mx-8 sm:pl-8"
  >
    <span class="meta !text-accent">{brand} · {visible.length}</span>
    <button
      type="button"
      class="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-accent"
      aria-label={t('garments.clearBrand')}
      onclick={() => setParams({ brand: null })}
    >
      <Icon name="x" size={16} />
    </button>
  </div>
{:else if colors.length > 1 || color}
  <div class="-mx-4 flex items-center gap-2 border-b border-line py-2 pr-1 pl-4 sm:-mx-8 sm:pl-8">
    <div
      class="flex min-w-0 flex-1 flex-wrap gap-2 p-1"
      role="group"
      aria-label={t('garments.color')}
    >
      {#each colors as c (c.name)}
        <button
          type="button"
          class="swatch-dot !h-6 !w-6 cursor-pointer outline-offset-2 transition-opacity focus-visible:outline-2 focus-visible:outline-accent aria-pressed:outline-[1.5px] aria-pressed:outline-accent"
          class:opacity-35={color && color !== c.name}
          style:background-color={c.hex}
          aria-pressed={color === c.name}
          aria-label={colorLabel(c.name)}
          title={colorLabel(c.name)}
          onclick={() => setParams({ color: color === c.name ? null : c.name })}
        ></button>
      {/each}
    </div>
    {#if color}
      <span class="meta shrink-0 !text-accent">{colorLabel(color)} · {visible.length}</span>
      <button
        type="button"
        class="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-accent"
        aria-label={t('garments.clearColor')}
        onclick={() => setParams({ color: null })}
      >
        <Icon name="x" size={16} />
      </button>
    {/if}
  </div>
{/if}

{#if !garments.loaded}
  <p class="py-16 text-center text-sm text-muted">{t('common.loading')}</p>
{:else if garments.error}
  <p class="py-16 text-center text-sm text-danger">{garments.error}</p>
{:else if byCategory.length === 0 && category}
  <p class="py-16 text-center text-sm text-muted">{t('garments.noCategory')}</p>
{:else if all.length === 0}
  <p class="mx-auto max-w-xs py-20 text-center text-sm text-muted">{t('garments.noItems')}</p>
{:else if visible.length === 0}
  <p class="py-16 text-center text-sm text-muted">{t('garments.noFilter')}</p>
{:else if place === 'gone'}
  <dl class="mt-4 flex gap-6 border-b border-line pb-3">
    <div>
      <dd class="font-serif text-3xl leading-none">{summary.count}</dd>
      <dt class="meta mt-1">{t('past.count')}</dt>
    </div>
    {#if summary.averageDays !== null}
      <div>
        <dd class="font-serif text-3xl leading-none">{duration(summary.averageDays)}</dd>
        <dt class="meta mt-1">{t('past.averageKept')}</dt>
      </div>
    {/if}
    <div>
      <dd class="font-serif text-3xl leading-none">{summary.thisYear}</dd>
      <dt class="meta mt-1">{t('past.thisYear')}</dt>
    </div>
  </dl>
  {#each past as section (section.year)}
    <section class="mt-5">
      <h2 class="meta mb-1.5">{section.year ?? t('past.noDate')} · {section.garments.length}</h2>
      <div class="ruled border-t border-line">
        <div class="ruled-grid ruled-grid-dense">
          {#each section.garments as g (g.id)}
            <GarmentCard
              garment={g}
              compact
              note={pastNote(g)}
              onopen={() => goto(appPath(`/wardrobe/${g.id}`))}
            />
          {/each}
        </div>
      </div>
    </section>
  {/each}
{:else}
  {#if place === 'home'}
    <p class="mt-3 text-sm text-muted">{t('place.homeHint')}</p>
  {/if}
  {#each sections as section (section.key)}
    <section class="mt-5">
      <h2 class="meta mb-1.5">{sectionLabel(section)} · {section.garments.length}</h2>
      <div class="ruled border-t border-line">
        <div class="ruled-grid ruled-grid-dense">
          {#each section.garments as g (g.id)}
            <GarmentCard garment={g} compact onopen={() => goto(appPath(`/wardrobe/${g.id}`))} />
          {/each}
        </div>
      </div>
    </section>
  {/each}
{/if}

<Sheet bind:this={addSheet} open={adding} title={t('garments.add')} onclosed={closeAdd}>
  {#if adding}
    {#if batchFiles}
      <GarmentBatch
        sheet={addSheet}
        files={batchFiles}
        place={place === 'gone' ? 'wardrobe' : place}
        onsave={addFromBatch}
        onfinished={finishBatch}
      />
    {:else}
      <GarmentForm
        bind:this={form}
        sheet={addSheet}
        multiple
        defaultPlace={place}
        onsave={addOne}
        onbatch={startBatch}
      />
    {/if}
  {/if}
</Sheet>
