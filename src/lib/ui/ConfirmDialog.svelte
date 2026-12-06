<script lang="ts">
  import { confirmation, respond } from './confirm.svelte.ts';

  let panel = $state<HTMLDialogElement>();
  const current = $derived(confirmation.current);

  // Opened after any sheet, so it sits above it in the top layer.
  $effect(() => {
    if (!panel) return;
    if (!current) panel.close();
    else if (!panel.open) panel.showModal();
  });
</script>

<!-- Bottom sheet on a phone, a centered dialog from sm: up. -->
<dialog
  bind:this={panel}
  class="fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none rounded-t-2xl border-t border-line bg-surface text-ink shadow-2xl backdrop:bg-scrim/30 sm:inset-0 sm:m-auto sm:max-w-sm sm:rounded-xl sm:border"
  role="alertdialog"
  aria-label={current?.title}
  oncancel={(e) => {
    e.preventDefault();
    respond(false);
  }}
  onclose={() => respond(false)}
  onclick={(e) => e.target === panel && respond(false)}
>
  {#if current}
    <div class="p-5">
      <h2 class="font-serif text-2xl text-ink italic">{current.title}</h2>
      <p class="mt-1.5 text-sm text-muted">{current.message}</p>
      <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          class="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-md border border-edge px-4 text-sm font-medium sm:w-auto"
          onclick={() => respond(false)}
        >
          {current.cancelLabel}
        </button>
        <button
          type="button"
          class="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-md px-4 text-sm font-medium sm:w-auto {current.danger
            ? 'bg-danger text-on-accent'
            : 'bg-accent text-on-accent'}"
          onclick={() => respond(true)}
        >
          {current.confirmLabel}
        </button>
      </div>
    </div>
  {/if}
</dialog>
