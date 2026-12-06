import { categoryOf } from '#lib/garments/filter.ts';
import type { Garment } from '#lib/garments/types.ts';

/** Colors, categories and materials describe the wardrobe as it is: only pieces in the
 *  wardrobe or being tried on, not those at home or gone. */
export function inWardrobe(garments: Garment[]): Garment[] {
  return garments.filter((g) => g.place === 'wardrobe' || g.place === 'trying');
}

export interface CategoryColorCount {
  colorHex: string | null;
  colorName: string | null;
  count: number;
}
export interface CategoryBreakdown {
  category: string;
  total: number;
  colors: CategoryColorCount[];
}

/** Categories by size, each with its colors by size. */
export function categoryBreakdown(garments: Garment[]): CategoryBreakdown[] {
  const cats = new Map<string, Map<string, CategoryColorCount>>();
  for (const g of inWardrobe(garments)) {
    const colors = cats.get(categoryOf(g)) ?? new Map();
    const key = `${g.colorName}|${g.colorHex}`;
    const entry = colors.get(key) ?? { colorHex: g.colorHex, colorName: g.colorName, count: 0 };
    entry.count++;
    colors.set(key, entry);
    cats.set(categoryOf(g), colors);
  }
  return [...cats]
    .map(([category, colors]) => {
      const list = [...colors.values()].sort((a, b) => b.count - a.count);
      return { category, total: list.reduce((n, c) => n + c.count, 0), colors: list };
    })
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
}

export interface ColorUsage {
  colorName: string;
  colorHex: string | null;
  garmentCount: number;
}

/** Pieces per color, most first; a piece without a name counts under its hex, one without
 *  any color is left out. */
export function colorUsage(garments: Garment[]): ColorUsage[] {
  const colors = new Map<string, ColorUsage>();
  for (const g of inWardrobe(garments)) {
    const label = g.colorName ?? g.colorHex;
    if (!label) continue;
    const entry = colors.get(label) ?? { colorName: label, colorHex: g.colorHex, garmentCount: 0 };
    entry.garmentCount++;
    entry.colorHex ??= g.colorHex;
    colors.set(label, entry);
  }
  return [...colors.values()].sort((a, b) => b.garmentCount - a.garmentCount);
}

export interface MaterialCount {
  material: string;
  count: number;
}

/** Pieces made partly of each material, most first. */
export function materialCounts(garments: Garment[]): MaterialCount[] {
  const counts = new Map<string, number>();
  for (const g of inWardrobe(garments)) {
    for (const name of new Set(g.material.map((m) => m.name))) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([material, count]) => ({ material, count }))
    .sort((a, b) => b.count - a.count || a.material.localeCompare(b.material));
}

export type RangePreset = 'week' | 'month' | 'year' | 'all';
export type Period = 'day' | 'month';

export const PRESETS: Record<RangePreset, { days: number | null; period: Period }> = {
  week: { days: 7, period: 'day' },
  month: { days: 30, period: 'day' },
  year: { days: 365, period: 'month' },
  all: { days: null, period: 'month' }
};

const DAY = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The first and last day (YYYY-MM-DD) of a preset ending today; null for no limit. */
export function presetRange(preset: RangePreset, now = new Date()) {
  const { days } = PRESETS[preset];
  if (days === null) return { start: null, end: null };
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return { start: isoDay(today - days * DAY), end: isoDay(today) };
}

type Range = { start: string | null; end: string | null };

/** Purchases (with a date) inside the range. Dates are YYYY-MM-DD, so strings compare. */
function purchases(garments: Garment[], { start, end }: Range) {
  return garments.flatMap((g) => {
    const date = g.purchaseDate?.slice(0, 10);
    if (!date || (start && date < start) || (end && date > end)) return [];
    return [{ g, date, price: g.purchasePrice ?? 0 }];
  });
}

export interface CategorySpending {
  category: string;
  totalSpent: number;
  garmentCount: number;
}

export function spendingByCategory(garments: Garment[], range: Range): CategorySpending[] {
  const cats = new Map<string, CategorySpending>();
  for (const { g, price } of purchases(garments, range)) {
    const category = categoryOf(g);
    const entry = cats.get(category) ?? { category, totalSpent: 0, garmentCount: 0 };
    entry.totalSpent += price;
    entry.garmentCount++;
    cats.set(category, entry);
  }
  return [...cats.values()].sort((a, b) => b.totalSpent - a.totalSpent);
}

export interface SpendingPoint {
  /** First day of the day or month, YYYY-MM-DD. */
  period: string;
  totalSpent: number;
}

export function spendingOverTime(
  garments: Garment[],
  period: Period,
  range: Range
): SpendingPoint[] {
  const buckets = new Map<string, number>();
  for (const { date, price } of purchases(garments, range)) {
    const key = period === 'month' ? `${date.slice(0, 7)}-01` : date;
    buckets.set(key, (buckets.get(key) ?? 0) + price);
  }
  return [...buckets]
    .map(([p, totalSpent]) => ({ period: p, totalSpent }))
    .sort((a, b) => a.period.localeCompare(b.period));
}
