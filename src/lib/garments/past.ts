import type { Garment } from './types.ts';

export interface PastSection {
  /** The year the pieces left, or null when it was not recorded. */
  year: number | null;
  garments: Garment[];
}

/** Gone pieces by the year they left, most recent first; undated ones last. */
export function pastSections(garments: Garment[]): PastSection[] {
  const byYear = new Map<number | null, Garment[]>();
  for (const garment of garments) {
    const year = garment.goneOn ? Number(garment.goneOn.slice(0, 4)) : null;
    byYear.set(year, [...(byYear.get(year) ?? []), garment]);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => (b ?? -Infinity) - (a ?? -Infinity))
    .map(([year, pieces]) => ({
      year,
      garments: pieces.sort((a, b) => (b.goneOn ?? '').localeCompare(a.goneOn ?? ''))
    }));
}

/** Days a gone piece was kept, when both ends are known. */
export function keptDays(garment: Garment): number | null {
  if (!garment.goneOn) return null;
  const from = Date.parse(garment.purchaseDate ?? garment.createdAt);
  const days = Math.round((Date.parse(garment.goneOn) - from) / 86_400_000);
  return days >= 0 ? days : null;
}

/** How many pieces left, how long they were kept on average (days), and how many this year. */
export function pastSummary(garments: Garment[], now = new Date()) {
  const gone = garments.filter((g) => g.place === 'gone');
  const kept = gone.map(keptDays).filter((d): d is number => d !== null);
  const year = String(now.getFullYear());
  return {
    count: gone.length,
    averageDays: kept.length ? kept.reduce((a, b) => a + b, 0) / kept.length : null,
    thisYear: gone.filter((g) => g.goneOn?.startsWith(year)).length
  };
}
