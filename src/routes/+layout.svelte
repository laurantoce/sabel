<script lang="ts">
  import '../app.css';
  import { Capacitor } from '@capacitor/core';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { handleAndroidBack } from '#lib/android-back.ts';
  import { appPath } from '#lib/paths.ts';
  import { select } from '#lib/db/index.ts';
  import { sweepPhotos } from '#lib/photos/index.ts';
  import '#lib/profile/appearance.svelte.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import type { TranslationKey } from '#lib/i18n/translations.ts';
  import ConfirmDialog from '#lib/ui/ConfirmDialog.svelte';
  import Icon, { type IconName } from '#lib/ui/Icon.svelte';
  import Toast from '#lib/ui/Toast.svelte';
  import UpdateBanner from '#lib/updates/UpdateBanner.svelte';

  let { children } = $props();

  const nav: { labelKey: TranslationKey; path: string; icon: IconName }[] = [
    { labelKey: 'nav.garments', path: '/wardrobe', icon: 'shirt' },
    { labelKey: 'nav.outfits', path: '/outfits', icon: 'layers' },
    { labelKey: 'nav.profile', path: '/profile', icon: 'user' }
  ];
  /** Mobile bottom bar; `null` is the slot for the add button. */
  const bar = [nav[0], nav[1], null, nav[2]];

  /** Sections that own a "+" (what it creates is up to the page that reads ?adding). */
  const addSections = ['wardrobe', 'outfits'];

  const active = (path: string) => page.url.pathname.startsWith(appPath(path));

  // ponytail: the profile has nothing to add; "+" there goes to the wardrobe.
  // Bring back the chooser sheet when outfits/AI need an entry from those screens.
  function add() {
    const section = page.route.id?.split('/')[1] ?? '';
    void goto(appPath(`/${addSections.includes(section) ? section : 'wardrobe'}?adding=1`));
  }

  onMount(() => {
    handleAndroidBack();
    // The service worker on the web, GitHub in the APK; loaded only where used.
    const updates = Capacitor.isNativePlatform()
      ? import('#lib/updates/native.ts').then((m) => m.startNativeUpdates())
      : import('#lib/updates/web.ts').then((m) => m.startWebUpdates());
    updates.catch(() => {});
    // Sync is optional: its code loads only on a device that has been connected.
    void (async () => {
      if (!(await select(`SELECT 1 FROM settings WHERE key = 'sync.token'`)).length) return;
      (await import('#lib/sync/scheduler.ts')).startSync();
    })().catch(() => {});
    // Photo files no garment or outfit points to (a crash between saving and writing) go once
    // the browser is idle.
    const sweep = () => void sweepPhotos().catch(() => {});
    if ('requestIdleCallback' in window) requestIdleCallback(sweep, { timeout: 10_000 });
    else setTimeout(sweep, 3000);
  });
</script>

<div class="flex h-full">
  <aside class="hidden w-60 shrink-0 flex-col border-r border-line bg-surface px-3 py-5 md:flex">
    <div class="flex items-center gap-2 px-3 pb-6">
      <span class="brand-mark h-9 w-9" aria-hidden="true"></span>
      <span class="text-base font-semibold tracking-tight">Sabel</span>
    </div>

    <nav class="flex flex-1 flex-col gap-1">
      {#each nav as item (item.path)}
        <a
          href={appPath(item.path)}
          aria-current={active(item.path) ? 'page' : undefined}
          class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-accent-soft hover:text-ink aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent"
        >
          <Icon name={item.icon} size={18} />
          {t(item.labelKey)}
        </a>
      {/each}
    </nav>
  </aside>

  <main class="relative h-full min-w-0 flex-1 [scrollbar-gutter:stable] overflow-y-auto">
    <div class="mx-auto max-w-6xl px-4 pt-3 pb-28 sm:px-8 md:py-8">
      <div class="mb-3 flex items-center md:hidden">
        <span class="flex items-center gap-1.5 font-serif text-2xl">
          <span class="brand-mark h-9 w-9" aria-hidden="true"></span>
          Sabel
        </span>
      </div>
      {@render children()}
    </div>
  </main>

  <nav
    class="fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-xl border border-ink bg-surface p-1 shadow-lg md:hidden"
    aria-label="Main"
  >
    {#each bar as item, i (i)}
      {#if item}
        <a
          href={appPath(item.path)}
          aria-current={active(item.path) ? 'page' : undefined}
          aria-label={t(item.labelKey)}
          class="flex h-11 w-11 items-center justify-center rounded-md text-muted transition-colors aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent"
        >
          <Icon name={item.icon} size={20} />
        </a>
      {:else}
        <button
          type="button"
          onclick={add}
          aria-label={t('nav.add')}
          class="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md bg-accent text-on-accent"
        >
          <Icon name="plus" size={26} />
        </button>
      {/if}
    {/each}
  </nav>
</div>

<ConfirmDialog />
<Toast />
<UpdateBanner />
