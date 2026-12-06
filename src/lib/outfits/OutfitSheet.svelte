<script lang="ts">
  import { untrack } from 'svelte';
  import AiOutfitMatch from '#lib/ai/AiOutfitMatch.svelte';
  import { garmentLabel } from '#lib/garments/label.ts';
  import { garments } from '#lib/garments/store.svelte.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import type { TranslationKey } from '#lib/i18n/translations.ts';
  import { askConfirm } from '#lib/ui/confirm.svelte.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import Sheet from '#lib/ui/Sheet.svelte';
  import { flash } from '#lib/ui/toast.svelte.ts';
  import FlatLay from './FlatLay.svelte';
  import GarmentThumb from './GarmentThumb.svelte';
  import { filterPick, pickable, pickCategories } from './pick.ts';
  import { createOutfit, updateOutfit } from './store.svelte.ts';
  import { OCCASIONS, SEASONS, type Outfit } from './types.ts';

  let {
    open,
    outfit = null,
    onclosed,
    onsaved
  }: {
    open: boolean;
    /** The outfit being edited; none for a new one. */
    outfit?: Outfit | null;
    onclosed: () => void;
    onsaved: (id: string) => void;
  } = $props();

  let sheet = $state<Sheet>();
  let name = $state('');
  let season = $state('');
  let occasion = $state('');
  let notes = $state('');
  let selected = $state<string[]>([]);
  let nameTouched = $state(false);
  let saving = $state(false);
  let error = $state<string | null>(null);
  let initial = '';

  let category = $state('');
  let query = $state('');

  const snapshot = () =>
    JSON.stringify([name.trim(), season, occasion, notes.trim(), [...selected].sort()]);
  const dirty = $derived(snapshot() !== initial);

  // Starts from the outfit (or empty) each time the sheet opens.
  $effect(() => {
    if (!open) return;
    untrack(() => {
      name = outfit?.name ?? '';
      season = outfit?.season ?? '';
      occasion = outfit?.occasion ?? '';
      notes = outfit?.notes ?? '';
      selected = [...(outfit?.garmentIds ?? [])];
      nameTouched = false;
      saving = false;
      error = null;
      category = '';
      query = '';
      initial = snapshot();
    });
  });

  const selectedSet = $derived(new Set(selected));
  const offered = $derived(pickable(garments.list, selectedSet));
  const categories = $derived(pickCategories(offered));
  const shown = $derived(filterPick(offered, category, query, t));
  // The preview keeps every chosen piece, whatever the filter shows.
  const chosen = $derived(garments.list.filter((g) => selectedSet.has(g.id)));

  function toggle(id: string) {
    selected = selectedSet.has(id) ? selected.filter((x) => x !== id) : [...selected, id];
  }

  /** Adds the garments the AI found in a photo of the look. */
  function addMatched(ids: string[]) {
    selected = [...selected, ...ids.filter((id) => !selectedSet.has(id))];
  }

  /** Picking the current value again clears it. */
  const pick = (current: string, value: string) => (current === value ? '' : value);

  async function requestClose() {
    if (saving) return;
    if (dirty) {
      const discard = await askConfirm({
        title: t('outfits.discardNewTitle'),
        message: t(outfit ? 'outfits.discardEditMessage' : 'outfits.discardNewMessage'),
        confirmLabel: t('common.discard'),
        danger: true
      });
      if (!discard) return;
    }
    onclosed();
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    nameTouched = true;
    if (!name.trim() || saving) return;
    saving = true;
    error = null;
    try {
      const input = {
        name: name.trim(),
        season: season || null,
        occasion: occasion || null,
        notes: notes.trim() || null,
        garmentIds: selected
      };
      let id: string;
      if (outfit) {
        await updateOutfit(outfit.id, input);
        id = outfit.id;
      } else {
        id = await createOutfit(input);
        flash(t('outfits.created'));
      }
      initial = snapshot();
      onsaved(id);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      saving = false;
    }
  }
</script>

{#snippet picker()}
  {#if garments.list.length === 0}
    <p class="text-sm text-muted">{t('outfitForm.noGarments')}</p>
  {:else}
    <input
      type="search"
      class="mb-3 w-full border-b border-edge bg-transparent py-2 text-base outline-none focus:border-accent"
      placeholder={t('outfitForm.filterPlaceholder')}
      aria-label={t('outfitForm.filterPlaceholder')}
      bind:value={query}
    />
    {#if categories.length > 1}
      <div class="mb-3 flex [scrollbar-width:none] gap-5 overflow-x-auto border-b border-line">
        {#each ['', ...categories] as c (c)}
          <button
            type="button"
            class="meta h-11 shrink-0 cursor-pointer border-b-2 {category === c
              ? 'border-accent !text-accent'
              : 'border-transparent'}"
            aria-pressed={category === c}
            onclick={() => (category = c)}
          >
            {c ? t(`category.${c}` as TranslationKey) : t('common.all')}
          </button>
        {/each}
      </div>
    {/if}
    <div class="grid grid-cols-3 border-t border-l border-line">
      {#each shown as g (g.id)}
        {@const on = selectedSet.has(g.id)}
        <button
          type="button"
          class="relative flex min-w-0 cursor-pointer flex-col gap-1 border-r border-b border-line p-1.5 text-left focus-visible:outline-2 focus-visible:outline-accent {on
            ? 'bg-accent-soft shadow-[inset_0_0_0_2px_var(--color-accent)]'
            : ''}"
          aria-pressed={on}
          onclick={() => toggle(g.id)}
        >
          <span class="flex aspect-square w-full items-center justify-center rounded-sm bg-tile">
            <GarmentThumb garment={g} />
          </span>
          <span class="w-full truncate text-xs">{garmentLabel(g, t)}</span>
          {#if on}
            <span class="absolute top-1 right-1 rounded-sm bg-accent p-0.5 text-on-accent">
              <Icon name="check" size={12} />
            </span>
          {/if}
        </button>
      {:else}
        <p class="col-span-3 border-r border-b border-line px-2 py-3 text-sm text-muted">
          {t('outfitForm.noMatch')}{query ? ` "${query}"` : ''}
        </p>
      {/each}
    </div>
  {/if}
  <div class="sheet-footer mt-3">
    {#if chosen.length}
      <!-- Short screens keep the room for the choices. -->
      <div class="mx-auto mb-3 h-28 w-28 [@media(max-height:44rem)]:hidden">
        <FlatLay garments={chosen} />
      </div>
    {/if}
    <button
      type="button"
      class="inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-md bg-accent px-4 font-medium text-on-accent"
      onclick={() => sheet?.back()}
    >
      {t('common.done')}{selected.length ? ` · ${selected.length}` : ''}
    </button>
  </div>
{/snippet}

<Sheet
  bind:this={sheet}
  {open}
  title={t(outfit ? 'outfits.editTitle' : 'outfits.new')}
  onclosed={requestClose}
>
  <form onsubmit={submit} class="flex flex-col gap-4">
    <div class="rows">
      <div>
        <input
          class="tag-name"
          bind:value={name}
          aria-label={t('common.name')}
          placeholder={t('form.namePlaceholder')}
          onblur={() => (nameTouched = true)}
        />
        {#if nameTouched && !name.trim()}
          <p class="pb-2 text-xs text-danger">{t('outfitForm.nameRequired')}</p>
        {/if}
      </div>

      <div>
        <button
          type="button"
          class="tag-row w-full cursor-pointer text-left"
          onclick={(e) => sheet?.showView(t('outfitForm.garmentsLabel'), picker, e.currentTarget)}
        >
          <span class="meta">{t('outfitForm.garmentsLabel')}</span>
          <span class="flex min-w-0 items-center gap-2">
            {#if selected.length}
              <span class="truncate">{selected.length} {t('outfitForm.selected')}</span>
            {:else}
              <span class="text-accent">{t('common.add')}</span>
            {/if}
            <span class="shrink-0 rotate-180 text-accent">
              <Icon name="chevron-left" size={14} />
            </span>
          </span>
        </button>
        {#if chosen.length}
          <div class="flex gap-2 overflow-x-auto pb-3">
            {#each chosen as g (g.id)}
              <span
                class="flex h-16 w-14 shrink-0 items-center justify-center rounded-sm bg-tile"
                title={garmentLabel(g, t)}
              >
                <GarmentThumb garment={g} />
              </span>
            {/each}
          </div>
        {/if}
      </div>

      <AiOutfitMatch onmatched={addMatched} />

      <div class="pt-3 pb-1" role="group" aria-label={t('common.season')}>
        <span class="meta">{t('common.season')}</span>
        <div class="words">
          {#each SEASONS as s (s)}
            <button
              type="button"
              aria-pressed={season === s}
              onclick={() => (season = pick(season, s))}
            >
              {t(`season.${s}`)}
            </button>
          {/each}
        </div>
      </div>

      <div class="pt-3 pb-1" role="group" aria-label={t('common.occasion')}>
        <span class="meta">{t('common.occasion')}</span>
        <div class="words">
          {#each OCCASIONS as o (o)}
            <button
              type="button"
              aria-pressed={occasion === o}
              onclick={() => (occasion = pick(occasion, o))}
            >
              {t(`occasion.${o}`)}
            </button>
          {/each}
        </div>
      </div>

      <label class="block py-2">
        <span class="meta">{t('common.notes')}</span>
        <textarea
          rows="2"
          class="w-full resize-none bg-transparent pt-1 text-base outline-none"
          bind:value={notes}
          placeholder={t('outfitForm.notesPlaceholder')}></textarea>
      </label>
    </div>

    {#if error}<p class="text-sm text-danger" role="alert">{error}</p>{/if}

    <div class="sheet-footer">
      <button
        type="submit"
        disabled={saving}
        class="inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-md bg-accent px-4 font-medium text-on-accent disabled:opacity-60"
      >
        {t(saving ? 'common.saving' : outfit ? 'common.saveChanges' : 'outfitForm.createOutfit')}
      </button>
    </div>
  </form>
</Sheet>
