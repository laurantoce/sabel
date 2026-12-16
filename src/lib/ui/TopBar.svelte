<script lang="ts">
  import type { Snippet } from 'svelte';
  import { afterNavigate, goto } from '$app/navigation';
  import { appPath } from '#lib/paths.ts';
  import { t } from '#lib/i18n/index.svelte.ts';
  import Icon from './Icon.svelte';

  let {
    fallback = '/',
    beforeBack,
    children
  }: {
    /** Where to go when there is no in-app history (deep link, reload). */
    fallback?: string;
    /** Resolve to false to stay on the screen (unsaved changes). */
    beforeBack?: () => Promise<boolean>;
    /** Actions on the right. */
    children?: Snippet;
  } = $props();

  // `from` is null when the app opened on this screen: nothing in-app to go back to.
  let canGoBack = false;
  afterNavigate(({ from }) => (canGoBack = from !== null));

  async function back() {
    if (beforeBack && !(await beforeBack())) return;
    if (canGoBack) history.back();
    else void goto(appPath(fallback), { replaceState: true });
  }
</script>

<!-- Phone-style bar for pushed screens: back on the left, actions on the right. -->
<div
  class="sticky top-0 z-20 -mx-4 mb-3 flex h-14 items-center justify-between bg-canvas px-4 sm:-mx-8 sm:px-8"
>
  <button
    type="button"
    class="-ml-3 flex h-11 w-11 cursor-pointer items-center justify-center text-ink"
    aria-label={t('common.back')}
    onclick={back}
  >
    <Icon name="chevron-left" size={26} />
  </button>
  <div class="-mr-3 flex items-center">{@render children?.()}</div>
</div>
