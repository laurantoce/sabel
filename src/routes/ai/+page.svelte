<script lang="ts">
  import { isReady, providerHost, type AiConfig } from '#lib/ai/config.ts';
  import { appPath } from '#lib/paths.ts';
  import { aiErrorMessage } from '#lib/ai/errors.ts';
  import type { Suggestion } from '#lib/ai/parse.ts';
  import { loadAiConfig } from '#lib/ai/store.ts';
  import SuggestionDetail from '#lib/ai/SuggestionDetail.svelte';
  import {
    deleteSuggestionSet,
    listSuggestionSets,
    type SuggestionSet
  } from '#lib/ai/suggestions.ts';
  import { garments, loadGarments } from '#lib/garments/store.svelte.ts';
  import { lang, t } from '#lib/i18n/index.svelte.ts';
  import FlatLay from '#lib/outfits/FlatLay.svelte';
  import { loadOutfits, outfits } from '#lib/outfits/store.svelte.ts';
  import { askConfirm } from '#lib/ui/confirm.svelte.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import Sheet from '#lib/ui/Sheet.svelte';
  import TopBar from '#lib/ui/TopBar.svelte';

  const EXAMPLES = [
    'suggestionForm.exampleWork',
    'suggestionForm.exampleWeekend',
    'suggestionForm.exampleEvening'
  ] as const;

  let config = $state<AiConfig>();
  let sets = $state<SuggestionSet[]>([]);
  let setsLoaded = $state(false);
  let question = $state('');
  let asking = $state(false);
  let error = $state('');
  /** The answer to the question just asked, shown above the history. */
  let fresh = $state<SuggestionSet>();
  let selected = $state<Suggestion | null>(null);

  const ready = $derived(!!config && isReady(config));
  const byId = $derived(new Map(garments.list.map((g) => [g.id, g])));
  const history = $derived(sets.filter((s) => s.id !== fresh?.id));

  $effect(() => {
    void loadGarments();
    void loadOutfits();
    void loadAiConfig().then((c) => (config = c));
    void listSuggestionSets()
      .then((list) => (sets = list))
      .finally(() => (setsLoaded = true));
  });

  /** The suggestion's pieces that still exist; a suggestion needs two to be worth showing. */
  const piecesOf = (s: Suggestion) => s.garmentIds.flatMap((id) => byId.get(id) ?? []);

  const sameSet = (a: string[], b: string[]) =>
    a.length === b.length && a.every((id) => b.includes(id));
  const existingOutfit = (s: Suggestion) =>
    outfits.list.find((o) =>
      sameSet(
        o.garmentIds,
        piecesOf(s).map((g) => g.id)
      )
    )?.id ?? null;

  async function ask(event: SubmitEvent) {
    event.preventDefault();
    if (asking || !ready) return;
    asking = true;
    error = '';
    fresh = undefined;
    try {
      const { askStylist } = await import('#lib/ai/service.ts');
      const set = await askStylist(question);
      fresh = set;
      if (set.id) sets = [set, ...sets];
    } catch (e) {
      error = aiErrorMessage(e);
    } finally {
      asking = false;
    }
  }

  async function remove(set: SuggestionSet) {
    const ok = await askConfirm({
      title: t('ai.deleteHistoryTitle'),
      message: t('ai.deleteHistoryMessage'),
      confirmLabel: t('common.delete'),
      danger: true
    });
    if (!ok) return;
    await deleteSuggestionSet(set.id);
    sets = sets.filter((s) => s.id !== set.id);
    if (fresh?.id === set.id) fresh = undefined;
  }

  const date = (iso: string) =>
    new Intl.DateTimeFormat(lang.current, { dateStyle: 'medium' }).format(new Date(iso));
</script>

{#snippet cards(list: Suggestion[])}
  <div class="divide-y divide-line">
    {#each list as s, i (i)}
      {@const pieces = piecesOf(s)}
      {#if pieces.length >= 2}
        <button
          type="button"
          class="flex w-full cursor-pointer flex-col gap-2 py-5 text-left"
          onclick={() => (selected = s)}
        >
          <div class="aspect-[4/3] w-full"><FlatLay garments={pieces} /></div>
          <span class="mt-1 font-serif text-2xl leading-tight italic">{s.title}</span>
          <span class="line-clamp-2 text-sm text-muted">{s.reasoning}</span>
          <span class="meta flex items-center gap-1.5">
            {pieces.length}
            {t(pieces.length === 1 ? 'garments.singular' : 'garments.plural')}
            {#if pieces.some((g) => g.place === 'trying')}· {t('garments.tryingOut')}{/if}
            {#if existingOutfit(s)}
              · <Icon name="check" size={12} /> {t('suggestionCard.saved')}
            {/if}
          </span>
        </button>
      {/if}
    {/each}
  </div>
{/snippet}

<svelte:head><title>{t('ai.title')} · Sabel</title></svelte:head>

<TopBar fallback="/outfits" />

<div class="max-w-xl">
  <header class="mb-5">
    <h1>{t('ai.title')}</h1>
    <p class="text-sm text-muted">{t('ai.description')}</p>
  </header>

  {#if config && !ready}
    <div class="border-y border-line py-5">
      <p class="text-sm text-muted">{t('ai.needsSetup')}</p>
      <a
        href={appPath('/profile/settings')}
        class="mt-2 inline-block font-medium text-accent underline"
      >
        {t('ai.setUp')}
      </a>
    </div>
  {:else if config}
    <form onsubmit={ask} class="flex flex-col">
      <label class="block">
        <span class="font-serif text-3xl leading-tight italic">{t('ai.question')}</span>
        <textarea
          rows="2"
          maxlength="200"
          class="mt-3 w-full resize-none border-b-2 border-edge bg-transparent pb-2 text-lg outline-none focus:border-accent"
          placeholder={t('ai.placeholder')}
          bind:value={question}></textarea>
      </label>

      <p class="meta mt-4 mb-2">{t('ai.or')}</p>
      <div class="rows mb-4">
        {#each EXAMPLES as key (key)}
          <button
            type="button"
            class="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-accent"
            onclick={() => (question = t(key))}
          >
            <span>{t(key)}</span>
            <span class="shrink-0 -rotate-45 text-accent">
              <Icon name="arrow-right" size={16} />
            </span>
          </button>
        {/each}
      </div>

      <button
        type="submit"
        disabled={asking}
        class="inline-flex min-h-12 w-full cursor-pointer items-center justify-between rounded-md bg-accent px-4 font-medium text-on-accent disabled:opacity-50"
      >
        <span>{t('ai.suggest')}</span>
        <Icon name="arrow-right" size={18} />
      </button>
      <p class="meta mt-2">
        {t('ai.online')} · {t('ai.sentTo').replace('{host}', providerHost(config!))}
      </p>
    </form>
  {/if}

  {#if asking}
    <p class="animate-pulse py-12 text-center font-serif text-xl text-muted italic" role="status">
      {t('ai.thinking')}
    </p>
  {:else if error}
    <p class="mt-6 text-sm text-danger" role="alert">{error}</p>
  {:else if fresh && fresh.suggestions.length === 0}
    <p class="py-10 text-center text-sm text-muted">{t('ai.noSuggestions')}</p>
  {:else if fresh}
    <div class="mt-6 border-t border-line">{@render cards(fresh.suggestions)}</div>
  {/if}

  {#if history.length}
    <h2 class="meta mt-8">{t('ai.history')}</h2>
    {#each history as set (set.id)}
      <section class="mt-3 border-t border-line">
        <div class="flex items-center justify-between gap-3 pt-3">
          <div class="min-w-0">
            <p class="truncate text-sm font-medium first-letter:uppercase">
              {set.question || t('ai.noQuestion')}
            </p>
            <p class="meta">{date(set.createdAt)}</p>
          </div>
          <button
            type="button"
            class="-mr-3 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center"
            aria-label={t('ai.deleteHistoryAria')}
            onclick={() => remove(set)}
          >
            <Icon name="trash" size={17} />
          </button>
        </div>
        {@render cards(set.suggestions)}
      </section>
    {/each}
  {:else if setsLoaded && !fresh && !asking}
    <p class="mx-auto max-w-xs py-16 text-center text-sm text-muted">{t('ai.nothingYet')}</p>
  {/if}
</div>

<Sheet open={!!selected} title={t('ai.suggestionSheetTitle')} onclosed={() => (selected = null)}>
  {#if selected}
    <SuggestionDetail
      suggestion={selected}
      garments={piecesOf(selected)}
      existingId={existingOutfit(selected)}
      onsaved={() => {}}
    />
  {/if}
</Sheet>
