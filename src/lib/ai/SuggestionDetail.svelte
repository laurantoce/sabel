<script lang="ts">
  import { untrack } from 'svelte';
  import { appPath } from '#lib/paths.ts';
  import { garmentLabel } from '#lib/garments/label.ts';
  import type { Garment } from '#lib/garments/types.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import type { TranslationKey } from '#lib/i18n/translations.ts';
  import FlatLay from '#lib/outfits/FlatLay.svelte';
  import { createOutfit } from '#lib/outfits/store.svelte.ts';
  import { flash } from '#lib/ui/toast.svelte.ts';
  import type { Suggestion } from './parse.ts';

  let {
    suggestion,
    garments,
    existingId = null,
    onsaved
  }: {
    suggestion: Suggestion;
    /** The suggested pieces as they are now. */
    garments: Garment[];
    /** An outfit with exactly these pieces, when there is one. */
    existingId?: string | null;
    onsaved: (id: string) => void;
  } = $props();

  let name = $state(untrack(() => suggestion.title));
  let saving = $state(false);
  let error = $state('');
  let savedId = $state<string | null>(null);
  const outfitId = $derived(savedId ?? existingId);

  const badge = $derived(
    [
      suggestion.season ? t(`season.${suggestion.season}` as TranslationKey) : null,
      suggestion.occasion ? t(`occasion.${suggestion.occasion}` as TranslationKey) : null
    ]
      .filter(Boolean)
      .join(' · ')
  );

  async function save() {
    if (saving || !name.trim()) return;
    saving = true;
    error = '';
    try {
      savedId = await createOutfit({
        name: name.trim(),
        season: suggestion.season,
        occasion: suggestion.occasion,
        notes: null,
        garmentIds: garments.map((g) => g.id)
      });
      flash(t('outfits.created'));
      onsaved(savedId);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      saving = false;
    }
  }
</script>

<div class="flex flex-col gap-4">
  <div class="aspect-square w-full"><FlatLay {garments} /></div>

  <div>
    <input
      class="tag-name"
      aria-label={t('suggestionDetail.outfitName')}
      bind:value={name}
      disabled={!!outfitId}
    />
    <p class="text-sm leading-relaxed text-muted">{suggestion.reasoning}</p>
    {#if badge}<p class="meta mt-2">{badge}</p>{/if}
  </div>

  <div class="rows">
    {#each garments as g (g.id)}
      <a href={appPath(`/wardrobe/${g.id}`)} class="tag-row">
        <span class="min-w-0 truncate">{garmentLabel(g, t)}</span>
        {#if g.place === 'trying'}<span class="meta shrink-0">{t('garments.tryingOut')}</span>{/if}
      </a>
    {/each}
  </div>

  {#if error}<p class="text-sm text-danger" role="alert">{error}</p>{/if}

  <div class="sheet-footer">
    {#if outfitId}
      <p class="flex items-center gap-2 text-sm">
        <span>{t('suggestionDetail.savedAsOutfit')}</span>
        <a href={appPath(`/outfits/${outfitId}`)} class="ml-auto font-medium text-accent underline">
          {t('suggestionDetail.viewOutfit')}
        </a>
      </p>
    {:else}
      <button
        type="button"
        class="inline-flex min-h-12 w-full cursor-pointer items-center justify-center rounded-md bg-accent px-4 font-medium text-on-accent disabled:opacity-50"
        disabled={saving || !name.trim()}
        onclick={save}
      >
        {saving ? t('common.saving') : t('suggestionDetail.saveAsOutfit')}
      </button>
    {/if}
  </div>
</div>
