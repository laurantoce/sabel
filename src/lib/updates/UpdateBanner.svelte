<script lang="ts">
  import { t } from '#lib/i18n/index.svelte.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import { banner } from './banner.svelte.ts';

  let el = $state<HTMLElement>();

  // A manual popover sits in the top layer, so it paints above modal sheets.
  $effect(() => {
    if (el && !el.matches(':popover-open')) el.showPopover();
  });
</script>

{#if banner.apply}
  <div
    bind:this={el}
    popover="manual"
    role="status"
    class="fixed inset-auto top-3 left-1/2 m-0 flex -translate-x-1/2 items-center gap-1 overflow-visible rounded-md border-0 bg-ink py-1 pr-1 pl-4 text-sm text-canvas shadow-lg"
  >
    <span class="meta !text-canvas">
      {banner.version
        ? t('updates.available').replace('{version}', banner.version)
        : t('updates.availableWeb')}
    </span>
    <button
      type="button"
      class="min-h-11 cursor-pointer px-3 font-medium underline underline-offset-4"
      onclick={() => banner.apply?.()}
    >
      {t('updates.update')}
    </button>
    <button
      type="button"
      class="flex h-11 w-11 cursor-pointer items-center justify-center"
      aria-label={t('common.close')}
      onclick={() => banner.dismiss?.()}
    >
      <Icon name="x" size={16} />
    </button>
  </div>
{/if}
