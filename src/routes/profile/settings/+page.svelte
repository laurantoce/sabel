<script lang="ts">
  import {
    isReady,
    PRESETS,
    PROVIDERS,
    parseModels,
    type AiConfig,
    type Provider
  } from '#lib/ai/config.ts';
  import { loadAiConfig, saveAiConfig } from '#lib/ai/store.ts';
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
  import { KEY_CHECK } from '#lib/updates/check.ts';
  import { settingsStore } from '#lib/updates/store.ts';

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

  // AI: off until turned on. Every change is stored at once; the key stays in this database.
  let ai = $state<AiConfig>();
  let modelsText = $state('');
  let aiBusy = $state(false);
  let aiStatus = $state('');
  let aiFailed = $state(false);

  $effect(() => {
    void loadAiConfig().then((c) => {
      ai = c;
      modelsText = c.models.join(', ');
    });
  });

  // Saves run one after another, each with the values as they were when it was asked for.
  let queue = Promise.resolve();
  let pendingSaves = 0;

  function persistAi(): Promise<void> {
    if (!ai) return Promise.resolve();
    ai.models = parseModels(modelsText);
    modelsText = ai.models.join(', ');
    const snapshot = $state.snapshot(ai);
    aiStatus = '';
    aiFailed = false;
    pendingSaves++;
    queue = queue
      .then(() => saveAiConfig(snapshot))
      .then(
        () => {
          if (--pendingSaves === 0) aiStatus = t('common.saved');
        },
        (e) => {
          pendingSaves--;
          aiFailed = true;
          aiStatus = e instanceof Error ? e.message : String(e);
        }
      );
    return queue;
  }

  function setAiEnabled(on: boolean) {
    if (!ai) return;
    ai.enabled = on;
    void persistAi();
  }

  function setProvider(p: Provider) {
    if (!ai) return;
    ai.provider = p;
    // A preset brings its address and models; "custom" keeps what was typed.
    if (p !== 'custom') {
      ai.baseUrl = PRESETS[p].baseUrl;
      modelsText = PRESETS[p].models.join(', ');
    }
    void persistAi();
  }

  async function testAi() {
    if (!ai || aiBusy) return;
    await persistAi();
    aiBusy = true;
    aiFailed = false;
    aiStatus = t('ai.testing');
    try {
      const { testConnection } = await import('#lib/ai/service.ts');
      const model = await testConnection($state.snapshot(ai));
      aiStatus = t('ai.testOk').replace('{model}', model);
    } catch (e) {
      aiFailed = true;
      aiStatus = t('ai.testFailed').replace(
        '{message}',
        e instanceof Error ? e.message : String(e)
      );
    } finally {
      aiBusy = false;
    }
  }

  // Update check (Android app only): on unless the saved value says off.
  let checkUpdates = $state(true);
  $effect(() => {
    void settingsStore.get(KEY_CHECK).then((v) => (checkUpdates = v !== 'off'));
  });
  function setCheckUpdates(on: boolean) {
    checkUpdates = on;
    void settingsStore.set(KEY_CHECK, on ? 'on' : 'off');
  }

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
      await downloadBackup(await exportBackup());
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

  <section class="mt-8" aria-labelledby="ai-heading">
    <h2 id="ai-heading" class="font-serif text-2xl italic">{t('ai.settings')}</h2>
    <p class="mt-1 text-sm text-muted">{t('ai.settingsNote')}</p>

    {#if ai}
      <fieldset class="mt-3 border-y border-line py-4">
        <legend class="sr-only">{t('ai.settings')}</legend>
        <div class="words">
          <button type="button" aria-pressed={!ai.enabled} onclick={() => setAiEnabled(false)}>
            {t('ai.off')}
          </button>
          <button type="button" aria-pressed={ai.enabled} onclick={() => setAiEnabled(true)}>
            {t('ai.on')}
          </button>
        </div>
      </fieldset>

      {#if ai.enabled}
        <fieldset class="border-b border-line py-4">
          <legend class="sr-only">{t('ai.provider')}</legend>
          <p class="meta mb-1" aria-hidden="true">{t('ai.provider')}</p>
          <div class="words">
            {#each PROVIDERS as p (p)}
              <button type="button" aria-pressed={ai.provider === p} onclick={() => setProvider(p)}>
                {t(`ai.provider.${p}`)}
              </button>
            {/each}
          </div>
          {#if ai.provider === 'ollama'}
            <p class="mt-2 text-xs text-muted">{t('ai.ollamaHint')}</p>
          {/if}
        </fieldset>

        <div class="rows">
          <label class="tag-row">
            <span class="meta">{t('ai.baseUrl')}</span>
            <input
              class="tag-input"
              type="url"
              autocomplete="off"
              spellcheck="false"
              bind:value={ai.baseUrl}
              onchange={persistAi}
              placeholder="https://…/v1"
            />
          </label>
          <label class="tag-row">
            <span class="meta">{t('ai.apiKey')}</span>
            <input
              class="tag-input"
              type="password"
              autocomplete="off"
              spellcheck="false"
              bind:value={ai.apiKey}
              onchange={persistAi}
              placeholder="—"
            />
          </label>
          <label class="tag-row">
            <span class="meta">{t('ai.models')}</span>
            <input
              class="tag-input"
              autocomplete="off"
              spellcheck="false"
              bind:value={modelsText}
              onchange={persistAi}
              placeholder="—"
            />
          </label>
        </div>
        <p class="meta mt-2">{t('ai.apiKeyHint')} · {t('ai.modelsHint')}</p>

        <div class="mt-3 flex items-baseline justify-between gap-3">
          <button
            type="button"
            disabled={aiBusy || !isReady(ai)}
            onclick={testAi}
            class="min-h-11 cursor-pointer font-medium text-accent disabled:opacity-50"
          >
            {t('ai.test')}
          </button>
          <span class="meta">{t('ai.online')}</span>
        </div>
        {#if !isReady(ai)}
          <p class="meta">{t('ai.incomplete')}</p>
        {/if}
      {/if}
      {#if aiStatus}
        <p class="mt-1 text-xs {aiFailed ? 'text-danger' : 'text-muted'}" role="status">
          {aiStatus}
        </p>
      {/if}
    {/if}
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

  <section class="mt-8">
    <fieldset class="border-y border-line py-4">
      <legend class="sr-only">{t('updates.check')}</legend>
      <p class="meta mb-1" aria-hidden="true">{t('updates.check')}</p>
      <div class="words">
        <button type="button" aria-pressed={checkUpdates} onclick={() => setCheckUpdates(true)}>
          {t('updates.on')}
        </button>
        <button type="button" aria-pressed={!checkUpdates} onclick={() => setCheckUpdates(false)}>
          {t('updates.off')}
        </button>
      </div>
      <p class="meta mt-2">{t('updates.checkHint')}</p>
    </fieldset>
    <p class="meta mt-4" data-testid="app-version">{t('updates.version')} {__APP_VERSION__}</p>
  </section>
</div>
