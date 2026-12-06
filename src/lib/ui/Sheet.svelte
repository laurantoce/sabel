<script module lang="ts">
  const DISMISS_DISTANCE = 120;
  const FLICK_MIN_DISTANCE = 24;
  const FLICK_SPEED = 0.65; // CSS pixels per millisecond
  const FLICK_WINDOW = 100;
</script>

<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { t } from '#lib/i18n/index.svelte.ts';
  import Icon from './Icon.svelte';

  interface DragSample {
    y: number;
    time: number;
  }

  interface SheetView {
    title: string;
    content: Snippet;
    trigger: HTMLElement;
    scrollTop: number;
    height: number;
  }

  let {
    open = false,
    title = '',
    onclosed,
    children
  }: {
    open?: boolean;
    title?: string;
    /** The user asked to close (drag, Escape, Android back, Close): the parent decides. */
    onclosed: () => void;
    children: Snippet;
  } = $props();

  let panel = $state<HTMLDialogElement>();
  let body = $state<HTMLElement>();
  let backButton = $state<HTMLButtonElement>();
  let view = $state.raw<SheetView | null>(null);

  let drag:
    { panel: HTMLElement; pointerId: number; startY: number; samples: DragSample[] } | undefined;

  // Opened with showModal(): Escape, the focus trap and the inert page come from the browser.
  $effect(() => {
    if (!panel) return;
    if (!open) {
      view = null;
      if (panel.open) panel.close();
    } else if (!panel.open) panel.showModal();
  });

  /** A view (a picker) shown in place of the body, opened from `trigger`. Back returns to the
   *  form and restores its scroll and focus. */
  export function showView(title: string, content: Snippet, trigger: HTMLElement): void {
    const next: SheetView = {
      title,
      content,
      trigger,
      scrollTop: body?.scrollTop ?? 0,
      height: panel?.offsetHeight ?? 0
    };
    view = next;
    void tick().then(() => {
      if (view === next) backButton?.focus();
    });
  }

  export function back(): void {
    const previous = view;
    if (!previous) return;
    view = null;
    void tick().then(() => {
      if (view || !open) return;
      previous.trigger.focus({ preventScroll: true });
      if (body) body.scrollTop = previous.scrollTop;
    });
  }

  function requestDismiss(): void {
    if (view) back();
    else onclosed();
  }

  /** Escape and Android back (see android-back.ts): let the parent decide. */
  function cancel(event: Event): void {
    // Without recent user activation Chrome makes cancel non-cancelable and closes the dialog
    // anyway; reopen() then asks the parent. Asking here too would ask twice.
    if (!event.cancelable) return;
    event.preventDefault();
    requestDismiss();
  }

  /** The browser may close the dialog without a cancelable cancel event; stay open until the
   *  parent says so. */
  function reopen(): void {
    if (!panel || !open || panel.open) return;
    panel.showModal();
    requestDismiss();
  }

  /** A click on ::backdrop targets the dialog itself, outside its box. */
  function backdropClick(event: MouseEvent): void {
    if (!panel || event.target !== panel) return;
    const box = panel.getBoundingClientRect();
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    if (!inside) requestDismiss();
  }

  function startDrag(event: PointerEvent): void {
    const grip = event.currentTarget as HTMLElement;
    if (
      !panel ||
      !event.isPrimary ||
      event.button !== 0 ||
      drag?.panel === panel ||
      (event.target as HTMLElement).closest('button') ||
      getComputedStyle(grip).touchAction !== 'none'
    ) {
      return;
    }
    grip.setPointerCapture(event.pointerId);
    drag = {
      panel,
      pointerId: event.pointerId,
      startY: event.clientY,
      samples: [{ y: event.clientY, time: event.timeStamp }]
    };
  }

  function moveDrag(event: PointerEvent): void {
    if (drag?.pointerId !== event.pointerId) return;
    drag.samples = drag.samples.filter((s) => event.timeStamp - s.time < FLICK_WINDOW);
    drag.samples.push({ y: event.clientY, time: event.timeStamp });
    const distance = Math.max(0, event.clientY - drag.startY);
    drag.panel.style.transitionProperty = 'none';
    drag.panel.style.translate = distance > 0 ? `0 ${distance}px` : '';
  }

  function endDrag(event: PointerEvent): void {
    const current = drag;
    if (current?.pointerId !== event.pointerId) return;
    drag = undefined;
    current.panel.style.removeProperty('transition-property');
    // A retained translate would make nested fixed sheets relative to this panel.
    current.panel.style.removeProperty('translate');
    if (event.type !== 'pointerup') return;

    const distance = event.clientY - current.startY;
    const recent = current.samples.find((s) => event.timeStamp - s.time < FLICK_WINDOW);
    const speed = recent
      ? (event.clientY - recent.y) / Math.max(1, event.timeStamp - recent.time)
      : 0;
    // A long drag or a quick flick asks to close; the sheet snaps back unless the parent agrees.
    if (distance >= DISMISS_DISTANCE || (distance >= FLICK_MIN_DISTANCE && speed >= FLICK_SPEED)) {
      requestDismiss();
    }
  }
</script>

<!-- Bottom sheet on phones, right-side panel from md. -->
<dialog
  bind:this={panel}
  class="fixed inset-x-0 top-auto bottom-0 m-0 h-auto max-h-[92dvh] w-full max-w-none flex-col overflow-hidden rounded-t-xl bg-surface text-ink shadow-2xl transition-[translate] duration-300 backdrop:bg-scrim/40 open:flex motion-reduce:transition-none md:inset-y-0 md:right-0 md:left-auto md:h-full md:max-h-none md:max-w-md md:rounded-none md:border-l md:border-line starting:open:translate-y-full"
  aria-label={view?.title ?? title}
  style:min-height={view ? `min(${view.height}px, 92dvh)` : null}
  oncancel={cancel}
  onclose={reopen}
  onclick={backdropClick}
>
  <div
    class="flex shrink-0 touch-none flex-col select-none md:touch-auto md:select-auto"
    role="presentation"
    onpointerdown={startDrag}
    onpointermove={moveDrag}
    onpointerup={endDrag}
    onpointercancel={endDrag}
    onlostpointercapture={endDrag}
  >
    <div class="mx-auto mt-3 h-1 w-9 shrink-0 rounded-full bg-line md:hidden"></div>
    {#if view}
      <header class="flex items-center gap-1 px-2 py-2">
        <button
          bind:this={backButton}
          type="button"
          class="flex h-11 w-11 cursor-pointer items-center justify-center"
          aria-label={t('common.back')}
          onclick={back}
        >
          <Icon name="chevron-left" size={24} />
        </button>
        <h2 class="font-serif text-2xl text-ink italic">{view.title}</h2>
      </header>
    {:else}
      <header class="flex items-center justify-between gap-3 py-2 pr-2 pl-5">
        <h2 class="font-serif text-2xl text-ink italic">{title}</h2>
        <button
          type="button"
          class="flex h-11 w-11 cursor-pointer items-center justify-center"
          aria-label={t('common.close')}
          onclick={requestDismiss}
        >
          <Icon name="x" size={20} />
        </button>
      </header>
    {/if}
  </div>
  <div bind:this={body} hidden={!!view} class="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-6">
    {@render children()}
  </div>
  {#if view}
    <div class="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-6">{@render view.content()}</div>
  {/if}
</dialog>
