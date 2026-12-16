<script lang="ts">
  import { lang, t } from '#lib/i18n/index.svelte.ts';
  import { appPath } from '#lib/paths.ts';
  import type { Garment } from '#lib/garments/types.ts';
  import Icon from '#lib/ui/Icon.svelte';
  import { bagStamps } from './bag-collection.ts';
  import { isOwned } from './brands.ts';

  /** The passport booklet: one ink stamp per owned brand. Its header opens the collection.
   *  The parent shows it only once there is a bag. */
  let { bags }: { bags: Garment[] } = $props();

  /** SVG geometry per shape; `room` is the width available to the brand name. */
  const shapes = {
    round: { viewBox: '-82 -82 164 164', width: 164, nameSize: 24, room: 94 },
    oval: { viewBox: '-98 -69 196 138', width: 196, nameSize: 29, room: 140 },
    rect: { viewBox: '-78 -42 156 84', width: 156, nameSize: 31, room: 122 }
  };

  const ownedCount = $derived(bags.filter(isOwned).length);

  const stamps = $derived.by(() => {
    const language = lang.current;
    const format = new Intl.DateTimeFormat(language, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    });
    return bagStamps(bags, language).map((stamp) => {
      const { maker, name } = stamp;
      const shape = maker?.seal ?? 'rect';
      const { nameSize, room, ...geometry } = shapes[shape];
      const city = maker?.city ?? null;
      const country = maker?.country ?? null;
      // The founding year is a fallback, worded so it cannot pass for a purchase date.
      const date = stamp.firstPurchase
        ? format.format(new Date(stamp.firstPurchase))
        : maker?.year
          ? `${t('bags.since')} ${maker.year}`
          : null;
      return {
        ...stamp,
        ...geometry,
        shape,
        date,
        // Without a verified city the country takes its place along the top edge.
        arcTop: city ?? country,
        arcBottom: city ? country : '✦ ✦ ✦',
        // Long names shrink to stay inside the stamp (0.45em is about one italic glyph).
        nameSize: Math.min(nameSize, Math.floor(room / (name.length * 0.45))),
        label: [name, city, country, date].filter(Boolean).join(', ')
      };
    });
  });
</script>

<section class="passport" aria-labelledby="bag-passport-title">
  <header class="flex items-center justify-between gap-3 px-1">
    <h2 id="bag-passport-title" class="font-serif text-2xl italic">{t('bags.passport')}</h2>
    <a href={appPath('/profile/bags')} class="collection-link" aria-label={t('bags.collection')}>
      {ownedCount}
      {ownedCount === 1 ? t('bags.singular') : t('bags.plural')}
      <span class="rotate-180"><Icon name="chevron-left" size={14} /></span>
    </a>
  </header>

  {#if stamps.length}
    <div class="paper">
      <ul class="stamps" aria-label={t('bags.stamps')}>
        {#each stamps as stamp, i (stamp.key)}
          <li>
            <svg
              class="stamp"
              role="img"
              aria-label={stamp.label}
              viewBox={stamp.viewBox}
              width={stamp.width}
              style:color={stamp.ink}
            >
              {#if stamp.shape === 'round'}
                <path id="stamp-top-{i}" d="M-57 0A57 57 0 0 1 57 0" fill="none" stroke="none" />
                <path id="stamp-bottom-{i}" d="M-68 0A68 68 0 0 0 68 0" fill="none" stroke="none" />
                <circle class="line" r="79" stroke-width="2.5" />
                <circle class="line" r="74" stroke-width="0.8" />
                <circle class="line" r="52" stroke-width="0.8" stroke-dasharray="2 3" />
                <text class="arc-large">
                  <textPath href="#stamp-top-{i}" startOffset="50%">{stamp.arcTop}</textPath>
                </text>
                <text class="arc-large">
                  <textPath href="#stamp-bottom-{i}" startOffset="50%">{stamp.arcBottom}</textPath>
                </text>
                <text x="-63" y="5">✦</text>
                <text x="63" y="5">✦</text>
                <text class="name" y={stamp.date ? 4 : 10} style:font-size="{stamp.nameSize}px">
                  {stamp.name}
                </text>
                {#if stamp.date}<text y="22">{stamp.date}</text>{/if}
              {:else if stamp.shape === 'oval'}
                <path id="stamp-top-{i}" d="M-70 0A70 41 0 0 1 70 0" fill="none" stroke="none" />
                <path id="stamp-bottom-{i}" d="M-73 0A73 51 0 0 0 73 0" fill="none" stroke="none" />
                <ellipse class="line" rx="95" ry="66" stroke-width="2.5" />
                <ellipse class="line" rx="90" ry="61" stroke-width="0.8" />
                <text class="arc-small">
                  <textPath href="#stamp-top-{i}" startOffset="50%">{stamp.arcTop}</textPath>
                </text>
                <text class="arc-large">
                  <textPath href="#stamp-bottom-{i}" startOffset="50%">{stamp.arcBottom}</textPath>
                </text>
                <text x="-75" y="5">✦</text>
                <text x="75" y="5">✦</text>
                <text class="name" y={stamp.date ? 3 : 10} style:font-size="{stamp.nameSize}px">
                  {stamp.name}
                </text>
                {#if stamp.date}
                  <path class="line" d="M-44 11H44M-44 29H44" stroke-width="0.8" />
                  <text y="24">{stamp.date}</text>
                {/if}
              {:else}
                <rect
                  class="line"
                  x="-74"
                  y="-38"
                  width="148"
                  height="76"
                  rx="6"
                  stroke-width="2.5"
                />
                <rect
                  class="line"
                  x="-69"
                  y="-33"
                  width="138"
                  height="66"
                  rx="3"
                  stroke-width="0.8"
                  stroke-dasharray="2 3"
                />
                <text class="name" y={stamp.date ? 5 : 10} style:font-size="{stamp.nameSize}px">
                  {stamp.name}
                </text>
                {#if stamp.date}<text y="24">{stamp.date}</text>{/if}
              {/if}
            </svg>
          </li>
        {/each}
      </ul>
    </div>
  {:else}
    <p class="px-1 pt-1 pb-2 text-sm">{t('bags.passportEmpty')}</p>
  {/if}
</section>

<style>
  /* A leather booklet with a paper page, the same in both themes. */
  .passport {
    padding: 0.375rem 0.75rem 0.75rem;
    border-radius: 6px 14px 14px 6px;
    background: #5e2e1b;
    color: #f6e3d8;
  }

  .collection-link {
    display: inline-flex;
    min-height: 2.75rem;
    align-items: center;
    gap: 0.25rem;
    font-family: var(--font-mono);
    font-size: 0.75rem;
  }

  .collection-link:focus-visible {
    outline: 2px solid currentcolor;
    outline-offset: -2px;
  }

  .paper {
    padding: 0.75rem 0.5rem;
    border-radius: 3px 8px 8px 3px;
    background: #f4ebda;
  }

  /* Stamps zigzag down the page; more overlap would hide text on narrow phones. */
  .stamps {
    display: flex;
    max-width: 20rem;
    margin-inline: auto;
    flex-direction: column;
  }

  .stamps li {
    max-width: 100%;
    align-self: flex-start;
  }

  .stamps li:nth-child(even) {
    align-self: flex-end;
  }

  .stamps li:only-child {
    align-self: center;
  }

  .stamps li + li {
    margin-top: -0.5rem;
  }

  .stamp {
    display: block;
    max-width: 100%;
    height: auto;
    rotate: -7deg;
  }

  .stamps li:nth-child(even) .stamp {
    rotate: 6deg;
  }

  .stamp text {
    fill: currentcolor;
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 500;
    letter-spacing: 1px;
    text-anchor: middle;
    text-transform: uppercase;
  }

  .stamp .arc-small {
    letter-spacing: 2.5px;
  }

  .stamp .arc-large {
    font-size: 14px;
    letter-spacing: 5px;
  }

  /* The size is set inline, since it depends on the name length. */
  .stamp text.name {
    font-family: var(--font-serif);
    font-style: italic;
    font-weight: 400;
    letter-spacing: 0;
    text-transform: none;
  }

  .line {
    fill: none;
    stroke: currentcolor;
  }
</style>
