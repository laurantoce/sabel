import { COLOR_PALETTE } from './colors.ts';
import type { Garment, GarmentInput, GarmentPlace, MaterialEntry } from './types.ts';

export const MATERIALS = [
  'cotton',
  'polyester',
  'viscose',
  'wool',
  'elastane',
  'nylon',
  'linen',
  'acrylic',
  'silk',
  'cashmere',
  'modal',
  'lyocell',
  'denim',
  'leather',
  'suede',
  'other'
] as const;

/** What the garment form edits. Numbers and dates stay strings, as typed. */
export interface FormValues {
  name: string;
  category: string;
  subType: string;
  colorHex: string;
  colorName: string;
  brand: string;
  purchaseDate: string;
  purchasePrice: string;
  notes: string;
  place: GarmentPlace;
  materials: MaterialEntry[];
}

/** A new piece has no color: an untouched field must not save it as black. */
export function emptyForm(place: GarmentPlace = 'wardrobe'): FormValues {
  return {
    name: '',
    category: 'other',
    subType: '',
    colorHex: '',
    colorName: '',
    brand: '',
    purchaseDate: '',
    purchasePrice: '',
    notes: '',
    place: place === 'gone' ? 'wardrobe' : place,
    materials: []
  };
}

export function formFromGarment(g: Garment): FormValues {
  return {
    name: g.name,
    category: g.category,
    subType: g.subType ?? '',
    colorHex: g.colorHex ?? '',
    colorName: g.colorName ?? '',
    brand: g.brand ?? '',
    purchaseDate: g.purchaseDate ?? '',
    purchasePrice: g.purchasePrice != null ? String(g.purchasePrice) : '',
    notes: g.notes ?? '',
    place: g.place,
    materials: g.material.map((m) => ({ ...m }))
  };
}

/** The row to store. A gone piece keeps its place: it comes back from its detail screen. */
export function toInput(v: FormValues, imagePath: string | null, keepPlace: boolean): GarmentInput {
  const price = v.purchasePrice.trim() === '' ? null : Number(v.purchasePrice);
  return {
    name: v.name.trim(),
    category: v.category,
    subType: v.subType.trim() || null,
    colorHex: v.colorHex || null,
    colorName: v.colorName || null,
    brand: v.brand.trim() || null,
    purchaseDate: v.purchaseDate || null,
    purchasePrice: price !== null && Number.isFinite(price) ? price : null,
    notes: v.notes.trim() || null,
    material: v.materials,
    imagePath,
    place: keepPlace ? undefined : v.place
  };
}

export function paletteColor(name: string) {
  return COLOR_PALETTE.find((c) => c.name.toLowerCase() === name.toLowerCase());
}

export function toggleMaterial(list: MaterialEntry[], name: string): MaterialEntry[] {
  return list.some((m) => m.name === name)
    ? list.filter((m) => m.name !== name)
    : [...list, { name, pct: null }];
}

/** A typed percentage, rounded and kept between 0 and 100; empty or invalid is none. */
export function parsePct(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : null;
}

export function setPct(list: MaterialEntry[], name: string, value: string): MaterialEntry[] {
  const pct = parsePct(value);
  return list.map((m) => (m.name === name ? { ...m, pct } : m));
}

export function pctTotal(list: MaterialEntry[]): number {
  return list.reduce((sum, m) => sum + (m.pct ?? 0), 0);
}

/** "Wool 80%, Cotton 20%", from already translated names. */
export function materialSummary(list: MaterialEntry[], label: (name: string) => string): string {
  return list.map((m) => (m.pct != null ? `${label(m.name)} ${m.pct}%` : label(m.name))).join(', ');
}

/** The listed materials plus any already on the piece that are not listed. */
export function materialOptions(list: MaterialEntry[]): string[] {
  return [...new Set<string>([...MATERIALS, ...list.map((m) => m.name)])];
}
