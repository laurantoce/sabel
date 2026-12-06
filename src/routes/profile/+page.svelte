<script lang="ts">
  import { downloadBackup, exportBackup } from '#lib/backup/export.ts';
  import { importBackup } from '#lib/backup/import.ts';
  import { t } from '#lib/i18n/index.svelte.ts';

  let picker: HTMLInputElement | undefined = $state();
  let busy = $state(false);
  let status = $state('');

  async function run(job: () => Promise<string>) {
    busy = true;
    status = t('backup.working');
    try {
      status = await job();
    } catch (e) {
      status = t('backup.failed').replace('{message}', e instanceof Error ? e.message : String(e));
    } finally {
      busy = false;
    }
  }

  const doExport = () =>
    run(async () => {
      downloadBackup(await exportBackup());
      return '';
    });

  function doImport(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    void run(async () => {
      const c = await importBackup(file);
      return t('backup.imported')
        .replace('{garments}', String(c.garments))
        .replace('{outfits}', String(c.outfits))
        .replace('{photos}', String(c.photos))
        .replace('{skipped}', String(c.skipped));
    });
  }
</script>

<svelte:head><title>{t('profile.title')} · Sabel</title></svelte:head>

<h1>{t('profile.title')}</h1>

<div class="mt-6 border-t border-line">
  <button
    type="button"
    disabled={busy}
    onclick={doExport}
    class="flex w-full items-baseline justify-between border-b border-line py-3 text-left text-accent disabled:opacity-50"
  >
    {t('backup.export')}
    <span class="meta">{t('backup.exportHint')}</span>
  </button>
  <button
    type="button"
    disabled={busy}
    onclick={() => picker?.click()}
    class="flex w-full items-baseline justify-between border-b border-line py-3 text-left text-accent disabled:opacity-50"
  >
    {t('backup.import')}
    <span class="meta">{t('backup.importHint')}</span>
  </button>
  <input
    bind:this={picker}
    type="file"
    accept=".zip,application/zip"
    class="hidden"
    data-testid="import-file"
    onchange={doImport}
  />
  <p class="meta mt-3" role="status">{status}</p>
</div>
