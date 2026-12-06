<script lang="ts">
  import { lang, t } from '#lib/i18n/index.svelte.ts';
  import type { TranslationKey } from '#lib/i18n/translations.ts';
  import { colorTranslationKey } from '#lib/garments/colors.ts';
  import { garments, loadGarments } from '#lib/garments/store.svelte.ts';
  import { countOutfits } from '#lib/profile/data.ts';
  import PieChart, { type PieSlice } from '#lib/profile/PieChart.svelte';
  import {
    categoryBreakdown,
    colorUsage,
    inWardrobe,
    materialCounts,
    PRESETS,
    presetRange,
    spendingByCategory,
    spendingOverTime,
    type CategoryColorCount,
    type RangePreset
  } from '#lib/profile/stats.ts';
  import TopBar from '#lib/ui/TopBar.svelte';

  const MATERIAL_COLORS: Record<string, string> = {
    cotton: '#d4c5a9',
    linen: '#e0d2b4',
    wool: '#b8956b',
    silk: '#e4c8d8',
    polyester: '#96b4cc',
    denim: '#4a6fa5',
    leather: '#8b5e3c',
    cashmere: '#c9a882',
    nylon: '#9eb8d0',
    other: '#c0bbb5'
  };
  const CATEGORY_COLORS: Record<string, string> = {
    top: '#c2683f',
    bottom: '#4a6fa5',
    dress: '#a8557f',
    outerwear: '#6b7f5e',
    activewear: '#d9a441',
    underwear: '#9e8bc4',
    swimwear: '#3fa7c2',
    shoes: '#8b5e3c',
    accessory: '#c9a882',
    other: '#8a8580'
  };
  const NO_COLOR = '#cbd5e1';

  type ChartType = 'pie' | 'bar';
  const chartTypes: { key: ChartType; label: TranslationKey }[] = [
    { key: 'pie', label: 'dashboard.chart.pie' },
    { key: 'bar', label: 'dashboard.chart.bar' }
  ];
  const presets: { key: RangePreset; label: TranslationKey }[] = [
    { key: 'week', label: 'dashboard.preset.week' },
    { key: 'month', label: 'dashboard.preset.month' },
    { key: 'year', label: 'dashboard.preset.year' },
    { key: 'all', label: 'dashboard.preset.all' }
  ];

  let chartType = $state<ChartType>('pie');
  let preset = $state<RangePreset>('all');
  let outfitTotal = $state<number>();

  const total = $derived(inWardrobe(garments.list).length);
  const categories = $derived(categoryBreakdown(garments.list));
  const colors = $derived(colorUsage(garments.list));
  const materials = $derived(materialCounts(garments.list));
  const maxCategory = $derived(Math.max(0, ...categories.map((c) => c.total)));

  const range = $derived(presetRange(preset));
  const spending = $derived(spendingByCategory(garments.list, range));
  const series = $derived(spendingOverTime(garments.list, PRESETS[preset].period, range));
  const totalSpent = $derived(spending.reduce((sum, c) => sum + c.totalSpent, 0));
  const maxCategorySpend = $derived(Math.max(0, ...spending.map((c) => c.totalSpent)));
  const maxSeries = $derived(Math.max(0, ...series.map((p) => p.totalSpent)));
  const daily = $derived(PRESETS[preset].period === 'day');

  $effect(() => {
    void loadGarments();
    void countOutfits().then((n) => (outfitTotal = n));
  });

  const categoryLabel = (c: string) => t(`category.${c}` as TranslationKey);
  const materialLabel = (m: string) => t(`material.${m}` as TranslationKey);
  const colorNameLabel = (name: string) => t(colorTranslationKey(name) as TranslationKey);
  const colorLabel = (c: CategoryColorCount) =>
    c.colorName ? colorNameLabel(c.colorName) : (c.colorHex ?? t('dashboard.noColor'));
  const pct = (value: number, max: number) => (max > 0 ? (value / max) * 100 : 0);
  const round = (value: number) => Math.round(value);
  const money = (value: number) =>
    new Intl.NumberFormat(lang.current, { style: 'currency', currency: 'EUR' }).format(value);
  const materialColor = (m: string) => MATERIAL_COLORS[m] ?? '#c0bbb5';

  function pointLabel(iso: string): string {
    const d = new Date(`${iso}T00:00:00Z`);
    return daily
      ? `${d.getUTCDate()}/${d.getUTCMonth() + 1}`
      : d.toLocaleDateString(lang.current, { month: 'short', timeZone: 'UTC' });
  }

  const categorySlices = $derived<PieSlice[]>(
    categories.map((c) => ({
      label: categoryLabel(c.category),
      value: c.total,
      color: CATEGORY_COLORS[c.category] ?? NO_COLOR
    }))
  );
  const colorSlices = $derived<PieSlice[]>(
    colors.map((c) => ({
      label: colorNameLabel(c.colorName),
      value: c.garmentCount,
      color: c.colorHex ?? NO_COLOR
    }))
  );
  const materialSlices = $derived<PieSlice[]>(
    materials.map((m) => ({
      label: materialLabel(m.material),
      value: m.count,
      color: materialColor(m.material)
    }))
  );
</script>

<svelte:head><title>{t('numbers.charts')} · Sabel</title></svelte:head>

<TopBar fallback="/profile/numbers" />

<div class="mx-auto max-w-xl">
  <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
    <h1>{t('numbers.charts')}</h1>
    <div class="segments" role="group" aria-label={t('dashboard.chart.toggleAria')}>
      {#each chartTypes as ct (ct.key)}
        <button
          type="button"
          class="text-sm"
          aria-pressed={chartType === ct.key}
          onclick={() => (chartType = ct.key)}
        >
          {t(ct.label)}
        </button>
      {/each}
    </div>
  </div>

  {#if garments.error}
    <p role="alert" class="py-12 text-center text-sm text-danger">{garments.error}</p>
  {:else if !garments.loaded}
    <p role="status" class="py-12 text-center text-sm text-muted">{t('common.loading')}</p>
  {:else}
    <dl class="mb-6 grid grid-cols-2 border-y border-line">
      <div class="flex flex-col-reverse py-4">
        <dt class="meta">{t('dashboard.garments')}</dt>
        <dd class="font-serif text-6xl leading-none">{total}</dd>
      </div>
      <div class="flex flex-col-reverse border-l border-line py-4 pl-4">
        <dt class="meta">{t('dashboard.outfits')}</dt>
        <dd class="font-serif text-6xl leading-none">{outfitTotal ?? '—'}</dd>
      </div>
    </dl>

    <section class="mb-8">
      <h2 class="meta mb-4">{t('dashboard.byCategory')}</h2>
      {#if categories.length === 0}
        <p class="text-sm text-muted">{t('dashboard.noGarments')}</p>
      {:else if chartType === 'pie'}
        <PieChart slices={categorySlices} />
      {:else}
        <div class="flex flex-col gap-3">
          {#each categories as cat (cat.category)}
            <div class="flex items-center gap-3 text-sm">
              <span class="w-24 shrink-0 truncate text-muted">{categoryLabel(cat.category)}</span>
              <div class="h-5 flex-1 overflow-hidden bg-line/60">
                <div
                  class="flex h-full overflow-hidden"
                  style:width="{pct(cat.total, maxCategory)}%"
                >
                  {#each cat.colors as c (`${c.colorName}|${c.colorHex}`)}
                    <div
                      class="h-full shrink-0 [box-shadow:inset_0_0_0_1px_#0000001a]"
                      style:flex={c.count}
                      style:background-color={c.colorHex ?? NO_COLOR}
                      title="{colorLabel(c)}: {c.count}"
                    ></div>
                  {/each}
                </div>
              </div>
              <span class="w-5 shrink-0 text-right text-muted">{cat.total}</span>
            </div>
          {/each}
        </div>
      {/if}
    </section>

    {#if colors.length > 0}
      <section class="mb-8 border-t border-line pt-5">
        <h2 class="meta mb-4">{t('dashboard.colors')}</h2>
        {#if chartType === 'pie'}
          <PieChart slices={colorSlices} />
        {:else}
          <div class="mb-4 flex h-8 overflow-hidden">
            {#each colors as col (col.colorName)}
              <div
                class="h-full shrink-0 [box-shadow:inset_0_0_0_1px_#0000001a]"
                style:flex={col.garmentCount}
                style:background-color={col.colorHex ?? NO_COLOR}
                title="{colorNameLabel(col.colorName)}: {col.garmentCount}"
              ></div>
            {/each}
          </div>
          <ul class="flex flex-col gap-2">
            {#each colors as col (col.colorName)}
              <li class="flex items-center gap-2 text-sm">
                <span class="swatch-dot" style:background-color={col.colorHex ?? NO_COLOR}></span>
                <span class="truncate text-muted">{colorNameLabel(col.colorName)}</span>
                <span class="ml-auto">{col.garmentCount}</span>
                <span class="meta w-9 shrink-0 text-right">
                  {round(pct(col.garmentCount, total))}%
                </span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}

    {#if materials.length > 0}
      <section class="mb-8 border-t border-line pt-5">
        <h2 class="meta mb-4">{t('dashboard.materials')}</h2>
        {#if chartType === 'pie'}
          <PieChart slices={materialSlices} />
        {:else}
          <div class="mb-4 flex h-7 overflow-hidden">
            {#each materials as m (m.material)}
              <div
                class="h-full shrink-0 [box-shadow:inset_0_0_0_1px_#0000001a]"
                style:flex={m.count}
                style:background-color={materialColor(m.material)}
                title="{materialLabel(m.material)}: {m.count}"
              ></div>
            {/each}
          </div>
          <ul class="flex flex-wrap gap-x-5 gap-y-1.5">
            {#each materials as m (m.material)}
              <li class="flex items-center gap-2 text-sm">
                <span class="swatch-dot" style:background-color={materialColor(m.material)}></span>
                <span class="text-muted">{materialLabel(m.material)}</span>
                <span>{m.count}</span>
                <span class="meta">{round(pct(m.count, total))}%</span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}

    <section class="border-t border-line pt-5">
      <div class="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        <h2 class="shrink-0 font-serif text-2xl italic">{t('dashboard.spending')}</h2>
        <div class="flex-1 border-t border-line"></div>
        <div class="segments" role="group" aria-label={t('dashboard.spending')}>
          {#each presets as p (p.key)}
            <button
              type="button"
              class="text-sm"
              aria-pressed={preset === p.key}
              onclick={() => (preset = p.key)}
            >
              {t(p.label)}
            </button>
          {/each}
        </div>
      </div>

      <p class="mb-4 flex flex-wrap items-baseline gap-x-3">
        <span class="meta">{t('dashboard.total')} · {t(`dashboard.period.${preset}`)}</span>
        <span class="font-serif text-3xl">{money(totalSpent)}</span>
      </p>

      {#if series.length === 0}
        <p class="text-sm text-muted">{t('dashboard.noPurchases')}</p>
      {:else}
        <div class="flex h-32 items-end gap-1 overflow-x-auto pb-1">
          {#each series as pt (pt.period)}
            <div class="flex h-full w-7 shrink-0 flex-col items-center justify-end gap-1">
              <div
                class="w-full bg-accent"
                style:height="{pct(pt.totalSpent, maxSeries)}%"
                title="{pt.period}: {money(pt.totalSpent)}"
              ></div>
              {#if series.length <= 14}
                <span class="text-[9px] leading-none text-faint">{pointLabel(pt.period)}</span>
              {/if}
            </div>
          {/each}
        </div>
      {/if}

      <h2 class="meta mt-6 mb-4">{t('dashboard.byCategory')}</h2>
      {#if spending.length === 0}
        <p class="text-sm text-muted">{t('dashboard.noSpending')}</p>
      {:else}
        <ul class="flex flex-col gap-3">
          {#each spending as c (c.category)}
            <li>
              <div class="mb-1 flex items-baseline justify-between text-sm">
                <span>{categoryLabel(c.category)}</span>
                <span>{money(c.totalSpent)}</span>
              </div>
              <div class="h-1.5 overflow-hidden bg-line/60">
                <div
                  class="h-full bg-accent/60"
                  style:width="{pct(c.totalSpent, maxCategorySpend)}%"
                ></div>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
</div>
