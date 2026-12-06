<script lang="ts">
  import { toast } from './toast.svelte.ts';

  let el = $state<HTMLElement>();

  // A manual popover sits in the top layer, so it paints above modal sheets.
  $effect(() => {
    if (el && !el.matches(':popover-open')) el.showPopover();
  });
</script>

{#if toast.text}
  <div
    bind:this={el}
    popover="manual"
    role="status"
    class="fixed inset-auto bottom-24 left-1/2 m-0 flex -translate-x-1/2 items-center gap-4 overflow-visible rounded-md border-0 bg-ink px-4 py-2 text-sm text-canvas shadow-lg md:bottom-6"
  >
    {toast.text}
  </div>
{/if}
