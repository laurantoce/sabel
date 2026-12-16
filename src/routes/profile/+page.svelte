<script lang="ts">
  import { t } from '#lib/i18n/index.svelte.ts';
  import { appPath } from '#lib/paths.ts';
  import { isBag } from '#lib/garments/bags.ts';
  import { garments, loadGarments } from '#lib/garments/store.svelte.ts';
  import { countOutfits } from '#lib/profile/data.ts';
  import BagPassport from '#lib/profile/BagPassport.svelte';
  import { initials, loadProfile } from '#lib/profile/profile.ts';
  import Icon from '#lib/ui/Icon.svelte';

  let name = $state('');
  let outfits = $state<number | null>(null);

  const bags = $derived(garments.list.filter(isBag));
  const owned = $derived(garments.list.filter((g) => g.place === 'wardrobe').length);

  $effect(() => {
    void loadGarments();
    void loadProfile().then((p) => (name = p.name));
    void countOutfits().then((n) => (outfits = n));
  });
</script>

<svelte:head><title>{t('profile.title')} · Sabel</title></svelte:head>

<div class="mx-auto max-w-md">
  <section class="flex items-center gap-4 rounded-lg border border-line bg-surface p-4">
    <div class="flex min-w-0 flex-[3] flex-col items-center text-center">
      <span
        class="flex h-16 w-16 items-center justify-center rounded-xl bg-accent font-serif text-3xl text-on-accent italic"
        aria-hidden="true"
      >
        {initials(name)}
      </span>
      <h1 class="mt-2 max-w-full break-words">{name || t('profile.title')}</h1>
    </div>
    <dl class="flex flex-[2] flex-col divide-y divide-line">
      <div class="flex flex-col-reverse pb-2">
        <dt class="meta">{t('dashboard.garments')}</dt>
        <dd class="font-serif text-4xl leading-none">{garments.loaded ? owned : '—'}</dd>
      </div>
      <div class="flex flex-col-reverse pt-2">
        <dt class="meta">{t('dashboard.outfits')}</dt>
        <dd class="font-serif text-4xl leading-none">{outfits ?? '—'}</dd>
      </div>
    </dl>
  </section>

  <!-- Appears with the first bag, and not before. -->
  {#if bags.length}
    <div class="mt-4"><BagPassport {bags} /></div>
  {/if}

  <nav class="rows mt-5">
    <a href={appPath('/profile/numbers')} class="tag-row !min-h-14">
      <span>{t('profile.numbers')}</span>
      <span class="rotate-180 text-accent"><Icon name="chevron-left" size={16} /></span>
    </a>
    <a href={appPath('/profile/settings')} class="tag-row !min-h-14">
      <span>{t('nav.settings')}</span>
      <span class="rotate-180 text-accent"><Icon name="chevron-left" size={16} /></span>
    </a>
  </nav>
</div>
