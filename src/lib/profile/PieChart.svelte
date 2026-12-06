<script lang="ts" module>
  export interface PieSlice {
    label: string;
    value: number;
    color: string;
  }
</script>

<script lang="ts">
  let { slices }: { slices: PieSlice[] } = $props();

  const TAU = Math.PI * 2;
  const R = 50;
  const C = 50;

  const total = $derived(slices.reduce((sum, s) => sum + s.value, 0));

  function wedgePath(start: number, end: number, full: boolean): string {
    if (full) {
      // a 360° sweep can't be expressed as one SVG arc: split into two half-circles
      return `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C} ${C + R} A ${R} ${R} 0 1 1 ${C} ${C - R} Z`;
    }
    const x0 = C + R * Math.cos(start);
    const y0 = C + R * Math.sin(start);
    const x1 = C + R * Math.cos(end);
    const y1 = C + R * Math.sin(end);
    return `M ${C} ${C} L ${x0} ${y0} A ${R} ${R} 0 ${end - start > Math.PI ? 1 : 0} 1 ${x1} ${y1} Z`;
  }

  const wedges = $derived.by(() => {
    if (total <= 0) return [];
    let angle = -Math.PI / 2; // start at 12 o'clock
    return slices
      .filter((s) => s.value > 0)
      .map((slice) => {
        const sweep = (slice.value / total) * TAU;
        const wedge = {
          ...slice,
          pct: Math.round((slice.value / total) * 100),
          path: wedgePath(angle, angle + sweep, slice.value === total)
        };
        angle += sweep;
        return wedge;
      });
  });

  // matched by label (not index) so a data reload doesn't leave a stale selection
  let selectedLabel = $state<string | null>(null);
  const selected = $derived(wedges.find((w) => w.label === selectedLabel) ?? null);

  const toggle = (label: string) => (selectedLabel = selectedLabel === label ? null : label);
</script>

{#if wedges.length === 0}
  <p class="text-sm text-muted">–</p>
{:else}
  <div class="flex flex-col gap-4">
    <div class="flex flex-col items-center gap-2">
      <svg viewBox="0 0 100 100" class="h-36 w-36">
        {#each wedges as w (w.label)}
          <path
            d={w.path}
            fill={w.color}
            aria-pressed={selected?.label === w.label}
            aria-label="{w.label}: {w.value} ({w.pct}%)"
            class="[transform-origin:50px_50px] origin-center cursor-pointer [stroke:var(--color-surface)] transition-[opacity,transform] duration-150 outline-none focus-visible:[outline:2px_solid_var(--color-accent)]"
            style:opacity={selected && selected.label !== w.label ? 0.35 : 1}
            style:transform={selected?.label === w.label ? 'scale(1.06)' : null}
            stroke-width="1.5"
            tabindex="0"
            role="button"
            onclick={() => toggle(w.label)}
            onkeydown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggle(w.label);
              }
            }}
          >
            <title>{w.label}: {w.pct}%</title>
          </path>
        {/each}
      </svg>
      <p
        class="meta flex h-5 items-center gap-1.5 border-l-2 pl-1.5"
        style:border-color={selected?.color ?? 'transparent'}
      >
        {#if selected}
          <span class="!text-ink">{selected.label}</span>
          <span>· {selected.value} · {selected.pct}%</span>
        {/if}
      </p>
    </div>

    <ul class="rows">
      {#each wedges as w (w.label)}
        <li>
          <button
            type="button"
            onclick={() => toggle(w.label)}
            aria-pressed={selected?.label === w.label}
            class="flex min-h-11 w-full cursor-pointer items-center gap-2 px-1 text-left text-sm focus-visible:outline-2 focus-visible:outline-accent {selected?.label ===
            w.label
              ? 'bg-accent-soft'
              : ''}"
          >
            <span class="swatch-dot" style:background-color={w.color}></span>
            <span class="truncate {selected?.label === w.label ? 'text-ink' : 'text-muted'}">
              {w.label}
            </span>
            <span class="ml-auto shrink-0 tabular-nums">{w.value}</span>
            <span class="meta w-10 shrink-0 text-right">{w.pct}%</span>
          </button>
        </li>
      {/each}
    </ul>
  </div>
{/if}
