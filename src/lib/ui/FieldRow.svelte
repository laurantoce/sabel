<script module lang="ts">
  import type { Snippet } from 'svelte';

  /** What a row needs from the sheet it sits in (see `Sheet.svelte`). */
  export interface ViewHost {
    showView(title: string, content: Snippet, trigger: HTMLElement): void;
    back(): void;
  }
</script>

<script lang="ts">
  import { t } from '#lib/i18n/index.svelte.ts';
  import Icon from './Icon.svelte';

  let {
    label,
    viewTitle,
    placeholder,
    value = null,
    swatch = null,
    sheet,
    onopen,
    children
  }: {
    label: string;
    /** The sheet header while the choices are shown; defaults to the label. */
    viewTitle?: string;
    placeholder?: string;
    value?: string | null;
    swatch?: string | null;
    sheet: ViewHost | undefined;
    onopen?: () => void;
    /** The choices: they replace the sheet body until Back. */
    children: Snippet;
  } = $props();

  let trigger = $state<HTMLButtonElement>();

  function open() {
    if (!sheet || !trigger) return;
    onopen?.();
    sheet.showView(viewTitle ?? label, children, trigger);
  }
</script>

<button
  type="button"
  bind:this={trigger}
  class="tag-row w-full cursor-pointer text-left"
  onclick={open}
>
  <span class="meta">{label}</span>
  <span class="flex min-w-0 items-center gap-2">
    {#if swatch}
      <span class="swatch-dot" style:background-color={swatch}></span>
    {/if}
    {#if value}
      <span class="truncate">{value}</span>
    {:else}
      <span class="text-accent">{placeholder ?? t('common.add')}</span>
    {/if}
    <span class="inline-flex shrink-0 rotate-180 text-accent">
      <Icon name="chevron-left" size={14} />
    </span>
  </span>
</button>
