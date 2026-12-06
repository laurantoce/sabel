<script lang="ts">
  import { onDestroy, type Snippet } from 'svelte';
  import { t } from '#lib/i18n/index.svelte.ts';
  import type { TranslationKey } from '#lib/i18n/translations.ts';
  import CutoutChoice from '#lib/cutout/CutoutChoice.svelte';
  import { CutoutFailure, removeBackground, type CutoutMode } from '#lib/cutout/index.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import { photoUrl, readPhoto, savePhoto } from './index.ts';

  let {
    saved = null,
    multiple = false,
    onbatch,
    autoCutout = null,
    children
  }: {
    /** The already saved photo (file name), when editing. */
    saved?: string | null;
    /** Let the library picker take several files; picking more than one calls `onbatch`. */
    multiple?: boolean;
    onbatch?: (files: File[]) => void;
    /** Remove the background of every photo shown through `load` (the batch queue's choice). */
    autoCutout?: CutoutMode | null;
    /** Room for actions on the picked photo (background removal, AI) once they exist. */
    children?: Snippet<[File | null]>;
  } = $props();

  let picked = $state.raw<{ file: File; url: string } | null>(null);
  let removed = $state(false);
  let savedUrl = $state<string>();
  let camera = $state<HTMLInputElement>();
  let library = $state<HTMLInputElement>();

  // Background removal runs on the device, only when tapped (or chosen for a batch).
  let mode = $state<CutoutMode | null>('subject');
  let cutting = $state(false);
  let progress = $state<number>();
  let cutError = $state<TranslationKey | null>(null);
  /** What the preview showed before the cut-out: a picked photo, or `null` for the saved one. */
  let before = $state.raw<{ photo: typeof picked } | null>(null);
  let run = 0;

  $effect(() => {
    const name = saved;
    savedUrl = undefined;
    if (!name) return;
    let current = true;
    void photoUrl(name).then((u) => {
      if (current) savedUrl = u;
    });
    return () => (current = false);
  });

  const preview = $derived(picked?.url ?? (removed ? undefined : savedUrl));

  /** Whether saving would change the stored photo. */
  export function dirty(): boolean {
    return removed || picked !== null;
  }

  /** The photo being edited, once one is picked. */
  export function file(): File | null {
    return picked?.file ?? null;
  }

  /** Shows a photo prepared elsewhere (the batch queue). Nothing is stored until `commit`. */
  export function load(file: File): void {
    reset();
    picked = { file, url: URL.createObjectURL(file) };
    removed = false;
    if (autoCutout) {
      mode = autoCutout;
      void cut();
    }
  }

  /** Forgets the photo on show and any cut-out made of it. */
  function reset() {
    run++;
    cutting = false;
    cutError = null;
    if (before?.photo) URL.revokeObjectURL(before.photo.url);
    before = null;
    if (picked) URL.revokeObjectURL(picked.url);
    picked = null;
  }

  async function cut() {
    if (!mode || cutting) return;
    const mine = ++run;
    cutting = true;
    progress = undefined;
    cutError = null;
    try {
      const source = (before ? before.photo : picked)?.file ?? (await savedFile());
      if (!source) throw new CutoutFailure('failed');
      const result = await removeBackground(source, mode, (p) => (progress = p));
      if (mine !== run) return;
      const original = before ?? { photo: picked };
      if (picked && before) URL.revokeObjectURL(picked.url);
      before = original;
      picked = { file: result, url: URL.createObjectURL(result) };
    } catch (e) {
      if (mine !== run) return;
      const code = e instanceof CutoutFailure ? e.code : 'failed';
      cutError =
        code === 'download'
          ? 'cutout.offline'
          : code === 'memory'
            ? 'cutout.memory'
            : code === 'notFound'
              ? 'photo.partFailed'
              : 'photo.cutoutFailed';
    } finally {
      if (mine === run) cutting = false;
    }
  }

  async function savedFile(): Promise<Blob | undefined> {
    return saved ? readPhoto(saved) : undefined;
  }

  function undo() {
    if (!before) return;
    run++;
    cutting = false;
    cutError = null;
    if (picked) URL.revokeObjectURL(picked.url);
    picked = before.photo;
    before = null;
  }

  /** Stores a picked photo: its name, `null` when it was removed, `undefined` when unchanged. */
  export async function commit(): Promise<string | null | undefined> {
    if (picked) return savePhoto(picked.file);
    return removed ? null : undefined;
  }

  function select(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = ''; // so the same file can be picked again
    if (files.length > 1 && multiple) {
      onbatch?.(files);
      return;
    }
    if (files[0]) load(files[0]);
  }

  // Removing brings the pickers back, so this is also how the photo is changed.
  function remove() {
    reset();
    removed = true;
  }

  onDestroy(() => {
    if (picked) URL.revokeObjectURL(picked.url);
    if (before?.photo) URL.revokeObjectURL(before.photo.url);
  });
</script>

<input
  bind:this={camera}
  type="file"
  accept="image/*"
  capture="environment"
  class="hidden"
  onchange={() => camera && select(camera)}
/>
<input
  bind:this={library}
  type="file"
  accept="image/*"
  {multiple}
  class="hidden"
  data-testid="photo-library"
  onchange={() => library && select(library)}
/>

{#if preview}
  <div class="relative overflow-hidden rounded-sm border border-line bg-tile">
    <img src={preview} alt={t('photo.alt')} class="h-64 w-full object-contain p-2" />
    <button
      type="button"
      class="absolute top-2 right-2 flex h-11 w-11 cursor-pointer items-center justify-center rounded-md border border-edge bg-surface text-ink shadow-sm"
      aria-label={t('photo.remove')}
      onclick={remove}
    >
      <Icon name="x" size={18} />
    </button>
  </div>
  <div class="mt-3 flex flex-col gap-1">
    <CutoutChoice bind:value={mode} />
    {#if cutting}
      <p class="meta" role="status">
        {progress !== undefined && progress < 1
          ? t('cutout.downloading').replace('{percent}', String(Math.round(progress * 100)))
          : t('photo.removingBackground')}
      </p>
    {:else}
      <div class="flex gap-2">
        <button
          type="button"
          class="inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-md border border-edge px-4 font-medium"
          onclick={cut}
        >
          {t('cutout.remove')}
        </button>
        {#if before}
          <button
            type="button"
            class="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-md border border-edge px-4 font-medium"
            onclick={undo}
          >
            {t('cutout.undo')}
          </button>
        {/if}
      </div>
    {/if}
    {#if cutError}
      <p class="text-xs text-danger" role="alert">{t(cutError)}</p>
    {/if}
  </div>
  {@render children?.(picked?.file ?? null)}
{:else}
  <div class="grid grid-cols-2 gap-2 md:grid-cols-1">
    <button
      type="button"
      class="meta flex h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-edge md:hidden"
      onclick={() => camera?.click()}
    >
      <Icon name="camera" size={22} />
      {t('photo.take')}
    </button>
    <button
      type="button"
      class="meta flex h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-edge"
      onclick={() => library?.click()}
    >
      <Icon name="image" size={22} />
      {t('photo.choose')}
    </button>
  </div>
{/if}
