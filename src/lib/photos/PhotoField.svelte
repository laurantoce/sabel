<script lang="ts">
  import { onDestroy, type Snippet } from 'svelte';
  import { t } from '#lib/i18n/index.svelte.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import { photoUrl, savePhoto } from './index.ts';

  let {
    saved = null,
    multiple = false,
    onbatch,
    children
  }: {
    /** The already saved photo (file name), when editing. */
    saved?: string | null;
    /** Let the library picker take several files; picking more than one calls `onbatch`. */
    multiple?: boolean;
    onbatch?: (files: File[]) => void;
    /** Room for actions on the picked photo (background removal, AI) once they exist. */
    children?: Snippet<[File | null]>;
  } = $props();

  let picked = $state.raw<{ file: File; url: string } | null>(null);
  let removed = $state(false);
  let savedUrl = $state<string>();
  let camera = $state<HTMLInputElement>();
  let library = $state<HTMLInputElement>();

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
    if (picked) URL.revokeObjectURL(picked.url);
    picked = { file, url: URL.createObjectURL(file) };
    removed = false;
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
    if (picked) URL.revokeObjectURL(picked.url);
    picked = null;
    removed = true;
  }

  onDestroy(() => picked && URL.revokeObjectURL(picked.url));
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
