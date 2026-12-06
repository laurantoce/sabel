<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { garmentPatch } from '#lib/ai/apply.ts';
  import AiFill from '#lib/ai/AiFill.svelte';
  import type { GarmentAnalysis } from '#lib/ai/parse.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import type { TranslationKey } from '#lib/i18n/translations.ts';
  import type { CutoutMode } from '#lib/cutout/index.ts';
  import PhotoField from '#lib/photos/PhotoField.svelte';
  import FieldRow, { type ViewHost } from '#lib/ui/FieldRow.svelte';
  import Icon from '#lib/ui/Icon.svelte';
  import { COLOR_PALETTE, colorTranslationKey } from './colors.ts';
  import { materialLabel, typeLabel } from './detail.ts';
  import {
    emptyForm,
    formFromGarment,
    materialOptions,
    materialSummary,
    pctTotal,
    setPct,
    toggleMaterial,
    toInput
  } from './form.ts';
  import { findGarmentType, GARMENT_TYPE_GROUPS, garmentTypeKey } from './garment-types.ts';
  import type { Garment, GarmentInput, GarmentPlace, MaterialEntry } from './types.ts';

  const PLACES: GarmentPlace[] = ['wardrobe', 'trying', 'home'];

  let {
    sheet,
    initial = null,
    defaultPlace = 'wardrobe',
    multiple = false,
    queued = false,
    autoAi = false,
    photo = null,
    cutout = null,
    onsave,
    onskip,
    onbatch
  }: {
    /** The sheet this form sits in: type, color and materials open as views of it. */
    sheet: ViewHost | undefined;
    initial?: Garment | null;
    /** Where a new piece goes: the place the wardrobe is showing. */
    defaultPlace?: GarmentPlace;
    /** Let the photo picker take several files; see `onbatch`. */
    multiple?: boolean;
    /** Part of a queue: the submit reads "Save and next" and a Skip button appears. */
    queued?: boolean;
    /** Ask the AI about the photo as soon as it is shown (chosen once for the batch queue). */
    autoAi?: boolean;
    /** A photo picked elsewhere (the batch queue), shown as if it was picked here. */
    photo?: File | null;
    /** Remove the background of that photo as soon as it is shown (the batch queue's choice). */
    cutout?: CutoutMode | null;
    /** Rejects when the save failed (after telling the user): the form stays open. */
    onsave: (input: GarmentInput) => Promise<void>;
    onskip?: () => void;
    onbatch?: (files: File[]) => void;
  } = $props();

  const start = untrack(() => (initial ? formFromGarment(initial) : emptyForm(defaultPlace)));
  const v = $state(start);
  const baseline = JSON.stringify(start);
  const keepPlace = untrack(() => initial?.place === 'gone');

  let photoField = $state<PhotoField>();
  let saving = $state(false);
  let photoError = $state<TranslationKey | null>(null);
  /** Materials being picked; applied to the form on Done only. */
  let draft = $state.raw<MaterialEntry[]>([]);

  onMount(() => {
    if (photo) photoField?.load(photo);
  });

  /** True once anything changed since the form opened. */
  export function isDirty(): boolean {
    return JSON.stringify(v) !== baseline || (photoField?.dirty() ?? false);
  }

  const colorLabel = (name: string) => t(colorTranslationKey(name) as TranslationKey);
  const matLabel = (name: string) => materialLabel(name, t);

  const typeText = $derived.by(() => {
    const type = findGarmentType(v.subType);
    if (type) return t(garmentTypeKey(type.type));
    if (v.subType) return v.subType;
    return initial || v.category !== 'other' ? t(`category.${v.category}` as TranslationKey) : null;
  });
  const materialText = $derived(materialSummary(v.materials, matLabel) || null);

  /** Fills the form from the AI's answer; returns how many fields it set. */
  function applyAi(analysis: GarmentAnalysis): number {
    const { patch, count } = garmentPatch(analysis, v.category);
    Object.assign(v, patch);
    return count;
  }

  function pickType(category: string, type: string) {
    v.category = category;
    v.subType = type;
    sheet?.back();
  }

  /** Picking the current color again clears it. */
  function pickColor(hex: string, name: string) {
    const clear = v.colorHex.toLowerCase() === hex.toLowerCase();
    v.colorHex = clear ? '' : hex;
    v.colorName = clear ? '' : name;
    sheet?.back();
  }

  function doneMaterials() {
    v.materials = draft;
    sheet?.back();
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    saving = true;
    photoError = null;
    try {
      let image: string | null | undefined;
      try {
        image = await photoField?.commit();
      } catch {
        photoError = 'photo.uploadFailed';
        return;
      }
      try {
        await onsave(
          toInput(v, image === undefined ? (initial?.imagePath ?? null) : image, keepPlace)
        );
      } catch {
        // The parent reports a failed save and the form stays as it is.
      }
    } finally {
      saving = false;
    }
  }
</script>

<form class="flex flex-col gap-4" onsubmit={submit}>
  <div>
    <PhotoField
      bind:this={photoField}
      saved={initial?.imagePath}
      {multiple}
      {onbatch}
      autoCutout={cutout}
    >
      {#snippet children(file)}
        <AiFill {file} auto={autoAi} onresult={applyAi} />
      {/snippet}
    </PhotoField>
    {#if photoError}
      <p class="mt-2 text-xs text-danger" role="alert">{t(photoError)}</p>
    {/if}
  </div>

  <div class="tag">
    <div class="tag-stitch">
      <FieldRow
        {sheet}
        label={t('garmentForm.garment')}
        viewTitle={t('garmentForm.pickGarment')}
        placeholder={t('garmentForm.choose')}
        value={typeText}
      >
        <div class="rows">
          {#each GARMENT_TYPE_GROUPS as group (group.category)}
            <section class="pt-2">
              {#if group.category !== 'other'}
                <h3 class="font-serif text-base text-muted italic">
                  {t(`category.${group.category}` as TranslationKey)}
                </h3>
              {/if}
              <div class="words">
                {#each group.types as type (type)}
                  <button
                    type="button"
                    aria-pressed={v.category === group.category &&
                      v.subType.trim().toLowerCase() === type}
                    onclick={() => pickType(group.category, type)}
                  >
                    {t(garmentTypeKey(type))}
                  </button>
                {/each}
              </div>
            </section>
          {/each}
        </div>
      </FieldRow>

      <FieldRow
        {sheet}
        label={t('garmentForm.color')}
        value={v.colorName ? colorLabel(v.colorName) : null}
        swatch={v.colorName ? v.colorHex : null}
      >
        <div
          class="grid grid-cols-4 items-start justify-items-center gap-x-1 gap-y-3 min-[22.5rem]:grid-cols-5"
        >
          {#each COLOR_PALETTE as c (c.hex)}
            {@const selected = v.colorHex.toLowerCase() === c.hex.toLowerCase()}
            <button
              type="button"
              class="group flex w-full cursor-pointer flex-col items-center gap-1.5 outline-none"
              aria-label={colorLabel(c.name)}
              aria-pressed={selected}
              onclick={() => pickColor(c.hex, c.name)}
            >
              <span
                class="h-11 w-11 rounded-full [box-shadow:inset_0_0_0_1px_#80808066] outline-offset-2 group-focus-visible:outline-2 group-focus-visible:outline-accent {selected
                  ? 'outline-2 outline-accent'
                  : ''}"
                style:background-color={c.hex}
              ></span>
              <span
                class="meta max-w-full text-center leading-tight break-words"
                aria-hidden="true"
              >
                {colorLabel(c.name)}
              </span>
            </button>
          {/each}
        </div>
      </FieldRow>

      <label class="tag-row">
        <span class="meta">{t('common.brand')}</span>
        <input class="tag-input" bind:value={v.brand} placeholder="—" />
      </label>

      <!-- Optional and secondary: only distinctive pieces need a name of their own. -->
      <label class="tag-row">
        <span class="meta">{t('common.name')}</span>
        <input
          class="tag-input"
          bind:value={v.name}
          placeholder={t('garmentForm.namePlaceholder')}
        />
      </label>

      <FieldRow
        {sheet}
        label={t('common.material')}
        viewTitle={t('garmentForm.materials')}
        value={materialText}
        onopen={() => (draft = v.materials)}
      >
        <div class="words">
          {#each materialOptions(draft) as m (m)}
            <button
              type="button"
              aria-pressed={draft.some((e) => e.name === m)}
              onclick={() => (draft = toggleMaterial(draft, m))}
            >
              {matLabel(m)}
            </button>
          {/each}
        </div>
        {#if draft.length}
          <h3 class="meta mt-5 mb-1">{t('garmentForm.composition')}</h3>
          <div class="rows">
            {#each draft as entry (entry.name)}
              <label class="flex min-h-12 items-center justify-between gap-3">
                <span class="text-sm">{matLabel(entry.name)}</span>
                <span class="flex items-center gap-2">
                  <input
                    type="number"
                    inputmode="numeric"
                    min="0"
                    max="100"
                    placeholder="—"
                    value={entry.pct ?? ''}
                    oninput={(e) => (draft = setPct(draft, entry.name, e.currentTarget.value))}
                    aria-label="{matLabel(entry.name)} %"
                    class="h-10 w-16 [appearance:textfield] rounded-sm border border-edge bg-transparent pr-2 text-right text-base focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span class="meta">%</span>
                </span>
              </label>
            {/each}
          </div>
        {/if}
        {#if pctTotal(draft) > 0}
          <p class="meta mt-2 text-right">{t('common.total')}: {pctTotal(draft)}%</p>
        {/if}
        <button
          type="button"
          class="mt-4 inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-md bg-accent px-4 font-medium text-on-accent"
          onclick={doneMaterials}
        >
          {t('common.done')}
        </button>
      </FieldRow>

      <label class="tag-row">
        <span class="meta">{t('garmentForm.price')}</span>
        <input
          type="number"
          inputmode="decimal"
          min="0"
          step="0.01"
          class="tag-input [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          bind:value={v.purchasePrice}
          placeholder="—"
        />
      </label>

      <label class="tag-row">
        <span class="meta">{t('garmentForm.date')}</span>
        <input type="date" class="tag-input" bind:value={v.purchaseDate} />
      </label>

      {#if !keepPlace}
        <div class="tag-row" role="group" aria-label={t('garmentForm.place')}>
          <span class="meta">{t('garmentForm.place')}</span>
          <span class="segments">
            {#each PLACES as p (p)}
              <button type="button" aria-pressed={v.place === p} onclick={() => (v.place = p)}>
                {t(`place.${p}`)}
              </button>
            {/each}
          </span>
        </div>
      {/if}

      <label class="block py-2">
        <span class="meta">{t('common.notes')}</span>
        <textarea
          rows="2"
          class="w-full resize-none bg-transparent pt-1 text-base outline-none"
          bind:value={v.notes}
          placeholder="—"></textarea>
      </label>
    </div>
  </div>

  {#if v.place === 'trying'}
    <p class="text-xs text-muted">{t('garmentForm.notBoughtHint')}</p>
  {/if}

  <div class="sheet-footer" class:flex={queued} class:gap-2={queued}>
    {#if queued}
      <button
        type="button"
        class="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-md border border-edge px-4 font-medium disabled:opacity-50"
        disabled={saving}
        onclick={() => onskip?.()}
      >
        {t('common.skip')}
      </button>
    {/if}
    <button
      type="submit"
      class="inline-flex min-h-12 w-full cursor-pointer items-center justify-between rounded-md bg-accent px-4 font-medium text-on-accent disabled:opacity-50"
      disabled={saving}
    >
      <span>
        {saving
          ? t('common.saving')
          : initial
            ? t('common.saveChanges')
            : queued
              ? t('garmentForm.saveAndNext')
              : t('garments.add')}
      </span>
      <Icon name="arrow-right" size={18} />
    </button>
  </div>
</form>
