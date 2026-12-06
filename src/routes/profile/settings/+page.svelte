<script lang="ts">
  import { downloadBackup, exportBackup } from '#lib/backup/export.ts';
  import { importBackup } from '#lib/backup/import.ts';
  import { lang, setLanguage, t } from '#lib/i18n/index.svelte.ts';
  import { LANGUAGE_OPTIONS } from '#lib/i18n/language.ts';
  import {
    ACCENTS,
    appearance,
    setAccent,
    setTheme,
    THEMES
  } from '#lib/profile/appearance.svelte.ts';
  import {
    GENDERS,
    loadProfile,
    parseAge,
    saveProfile,
    SKIN_TONES,
    SKIN_TONE_SWATCH,
    type Profile
  } from '#lib/profile/profile.ts';
  import { askConfirm } from '#lib/ui/confirm.svelte.ts';
  import TopBar from '#lib/ui/TopBar.svelte';

  let saved = $state<Profile>();
  let name = $state('');
  // A number input binds a number (or null when empty), a typed value or a saved one a string.
  let age = $state<number | string | null>('');
  let gender = $state<string | null>(null);
  let skinTone = $state<string | null>(null);
  let ageTouched = $state(false);
  let saving = $state(false);
  let justSaved = $state(false);
  let error = $state('');

  const ageText = $derived(String(age ?? ''));
  const parsedAge = $derived(parseAge(ageText));
  const ageInvalid = $derived(parsedAge === undefined);
  const dirty = $derived(
    !!saved &&
      (name.trim() !== saved.name ||
        (parsedAge !== undefined && parsedAge !== saved.age) ||
        (ageText.trim() !== '' && ageInvalid) ||
        gender !== saved.gender ||
        skinTone !== saved.skinTone)
  );

  function apply(profile: Profile) {
    saved = profile;
    name = profile.name;
    age = profile.age === null ? '' : String(profile.age);
    gender = profile.gender;
    skinTone = profile.skinTone;
  }

  $effect(() => {
    void loadProfile().then(apply, (e) => (error = e instanceof Error ? e.message : String(e)));
  });

  async function save(e?: Event) {
    e?.preventDefault();
    if (!saved || saving) return;
    if (parsedAge === undefined) {
      ageTouched = true;
      return;
    }
    saving = true;
    justSaved = false;
    error = '';
    try {
      const next: Profile = { name: name.trim(), age: parsedAge, gender, skinTone };
      await saveProfile(next);
      apply(next);
      justSaved = true;
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    } finally {
      saving = false;
    }
  }

  async function confirmLeave(): Promise<boolean> {
    if (!dirty) return true;
    return askConfirm({
      title: t('profile.discardTitle'),
      message: t('profile.discardMessage'),
      confirmLabel: t('common.discard'),
      danger: true
    });
  }

  const toggleGender = (g: string) => (gender = gender === g ? null : g);
  const toggleTone = (tone: string) => (skinTone = skinTone === tone ? null : tone);

  // Backup: the whole wardrobe as one zip.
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
      // The import may have set the profile and the language.
      void loadProfile().then(apply);
      return t('backup.imported')
        .replace('{garments}', String(c.garments))
        .replace('{outfits}', String(c.outfits))
        .replace('{photos}', String(c.photos))
        .replace('{skipped}', String(c.skipped));
    });
  }
</script>

<svelte:head><title>{t('nav.settings')} · Sabel</title></svelte:head>

<TopBar fallback="/profile" beforeBack={confirmLeave}>
  {#if dirty}
    <button
      type="button"
      class="mr-3 min-h-11 cursor-pointer px-2 font-medium text-accent disabled:opacity-50"
      disabled={saving}
      onclick={() => save()}
    >
      {saving ? t('common.saving') : t('common.save')}
    </button>
  {:else if justSaved}
    <p class="mr-3 flex items-center gap-1.5 text-sm text-muted" aria-live="polite">
      {t('common.saved')}
    </p>
  {/if}
</TopBar>

<div class="mx-auto max-w-md">
  <h1>{t('nav.settings')}</h1>

  {#if error}
    <p class="mt-4 text-center text-sm text-danger" role="alert">{error}</p>
  {/if}

  <form onsubmit={save}>
    <section class="mt-8">
      <h2 class="font-serif text-2xl italic">{t('profile.about')}</h2>
      <p class="mt-1 text-sm text-muted">{t('profile.description')}</p>

      {#if saved}
        <div class="rows mt-3">
          <label class="tag-row">
            <span class="meta">{t('profile.name')}</span>
            <input class="tag-input" bind:value={name} autocomplete="name" placeholder="—" />
          </label>
          <label class="tag-row">
            <span class="meta">{t('profile.age')}</span>
            <input
              class="tag-input [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              type="number"
              inputmode="numeric"
              min="0"
              max="150"
              bind:value={age}
              onblur={() => (ageTouched = true)}
              placeholder="—"
            />
          </label>
        </div>
        {#if ageTouched && ageInvalid}
          <p class="mt-1.5 text-xs text-danger">{t('profile.ageInvalid')}</p>
        {/if}

        <fieldset class="border-b border-line py-4">
          <legend class="sr-only">{t('profile.gender')}</legend>
          <p class="meta mb-1" aria-hidden="true">{t('profile.gender')}</p>
          <div class="words">
            {#each GENDERS as g (g)}
              <button type="button" aria-pressed={gender === g} onclick={() => toggleGender(g)}>
                {t(`gender.${g}`)}
              </button>
            {/each}
          </div>
        </fieldset>

        <fieldset class="border-b border-line py-4">
          <legend class="sr-only">{t('profile.skinTone')}</legend>
          <p class="meta mb-3 flex justify-between gap-3" aria-hidden="true">
            <span>{t('profile.skinTone')}</span>
            <span>{t('profile.skinToneScale')}</span>
          </p>
          <!-- Five per row keeps the ten tones even and each one easy to tap. -->
          <div class="grid grid-cols-5 justify-items-center gap-y-3">
            {#each SKIN_TONES as tone (tone)}
              <button
                type="button"
                class="swatch-dot !h-11 !w-11 cursor-pointer outline-offset-3 focus-visible:outline-2 focus-visible:outline-accent aria-pressed:outline-2 aria-pressed:outline-accent"
                style:background-color={SKIN_TONE_SWATCH[tone]}
                aria-pressed={skinTone === tone}
                aria-label="{t('profile.skinTone')} {tone}/10"
                onclick={() => toggleTone(tone)}
              ></button>
            {/each}
          </div>
          <p class="meta mt-2 flex justify-between">
            <span>{t('skin.fair')}</span>
            <span>{t('skin.deep')}</span>
          </p>
        </fieldset>
      {/if}
    </section>

    <!-- Lets the keyboard's enter key submit; the visible Save lives in the top bar. -->
    <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true"></button>
  </form>

  <section class="mt-8">
    <h2 class="font-serif text-2xl italic">{t('profile.preferences')}</h2>

    <fieldset class="mt-3 border-y border-line py-4">
      <legend class="sr-only">{t('appearance.theme')}</legend>
      <p class="meta mb-1" aria-hidden="true">{t('appearance.theme')}</p>
      <div class="words">
        {#each THEMES as theme (theme.value)}
          <button
            type="button"
            aria-pressed={appearance.theme === theme.value}
            onclick={() => setTheme(theme.value)}
          >
            {t(theme.label)}
          </button>
        {/each}
      </div>
    </fieldset>

    <fieldset class="border-b border-line py-4">
      <legend class="sr-only">{t('appearance.accent')}</legend>
      <p class="meta mb-3" aria-hidden="true">{t('appearance.accent')}</p>
      <div class="grid grid-cols-4">
        {#each ACCENTS as accent (accent.value)}
          <button
            type="button"
            class="flex cursor-pointer flex-col items-center gap-2 focus-visible:outline-2 focus-visible:outline-accent"
            aria-pressed={appearance.accent === accent.value}
            aria-label={t(accent.label)}
            onclick={() => setAccent(accent.value)}
          >
            <span
              class="swatch-dot !h-11 !w-11 outline-offset-3 {appearance.accent === accent.value
                ? 'outline-2 outline-ink'
                : ''}"
              style:background-color="var(--accent-{accent.value})"
            ></span>
            <span class="meta {appearance.accent === accent.value ? '!text-ink' : ''}">
              {t(accent.label)}
            </span>
          </button>
        {/each}
      </div>
    </fieldset>

    <fieldset class="border-b border-line py-4">
      <legend class="sr-only">{t('profile.language')}</legend>
      <p class="meta mb-1" aria-hidden="true">{t('profile.language')}</p>
      <div class="words">
        {#each LANGUAGE_OPTIONS as option (option.code)}
          <button
            type="button"
            aria-pressed={lang.current === option.code}
            onclick={() => setLanguage(option.code)}
          >
            {option.nativeLabel}
          </button>
        {/each}
      </div>
    </fieldset>
  </section>

  <section class="mt-8">
    <h2 class="font-serif text-2xl italic">{t('profile.backup')}</h2>
    <div class="rows mt-3">
      <button
        type="button"
        disabled={busy}
        onclick={doExport}
        class="flex w-full items-baseline justify-between py-3 text-left text-accent disabled:opacity-50"
      >
        {t('backup.export')}
        <span class="meta">{t('backup.exportHint')}</span>
      </button>
      <button
        type="button"
        disabled={busy}
        onclick={() => picker?.click()}
        class="flex w-full items-baseline justify-between py-3 text-left text-accent disabled:opacity-50"
      >
        {t('backup.import')}
        <span class="meta">{t('backup.importHint')}</span>
      </button>
    </div>
    <input
      bind:this={picker}
      type="file"
      accept=".zip,application/zip"
      class="hidden"
      data-testid="import-file"
      onchange={doImport}
    />
    <p class="meta mt-3" role="status">{status}</p>
  </section>
</div>
