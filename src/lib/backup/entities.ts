// Database row <-> export-format entity, shared by backup (export/import) and sync.
import { suggestionsFromJson } from '#lib/ai/suggestions.ts';
import type { ExportGarment, ExportOutfit, ExportProfile, ExportSuggestion } from './parse.ts';

type Row = Record<string, any>;

function materials(text: unknown): ExportGarment['materials'] {
  try {
    const v = JSON.parse(String(text ?? '[]'));
    return Array.isArray(v)
      ? v.map((m) => ({ name: String(m.name), pct: typeof m.pct === 'number' ? m.pct : null }))
      : [];
  } catch {
    return [];
  }
}

const photoName = (n: unknown) => (typeof n === 'string' && n ? n : null);

export function garmentToExport(r: Row): ExportGarment {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    subType: r.sub_type,
    color: r.color_hex ? { hex: r.color_hex, name: r.color_name } : null,
    materials: materials(r.material),
    brand: r.brand,
    purchase:
      r.purchase_date != null || r.purchase_price != null
        ? { date: r.purchase_date, price: r.purchase_price }
        : null,
    photo: photoName(r.image_path),
    sourceUrl: r.source_url,
    notes: r.notes,
    occasion: r.occasion,
    place: r.place,
    gone: r.gone_on != null || r.gone_how != null ? { on: r.gone_on, how: r.gone_how } : null,
    favorite: !!r.favorite,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

/** Columns for `garments`. `image` replaces the image_path column (import leaves it out when a
 *  photo could not be restored). */
export function garmentToRow(
  g: ExportGarment,
  image: Record<string, unknown> = { image_path: g.photo }
): Record<string, unknown> {
  return {
    id: g.id,
    name: g.name,
    category: g.category,
    color_hex: g.color?.hex ?? null,
    color_name: g.color?.name ?? null,
    brand: g.brand,
    purchase_date: g.purchase?.date ?? null,
    purchase_price: g.purchase?.price ?? null,
    ...image,
    source_url: g.sourceUrl,
    notes: g.notes,
    occasion: g.occasion,
    material: JSON.stringify(g.materials),
    sub_type: g.subType,
    place: g.place,
    gone_on: g.gone?.on ?? null,
    gone_how: g.gone?.how ?? null,
    favorite: g.favorite ? 1 : 0,
    created_at: g.createdAt,
    updated_at: g.updatedAt
  };
}

export function outfitToExport(r: Row, garmentIds: string[]): ExportOutfit {
  return {
    id: r.id,
    name: r.name,
    season: r.season,
    occasion: r.occasion,
    notes: r.notes,
    photo: photoName(r.image_path),
    garmentIds,
    favorite: !!r.favorite,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export function outfitToRow(
  o: ExportOutfit,
  image: Record<string, unknown> = { image_path: o.photo }
): Record<string, unknown> {
  return {
    id: o.id,
    name: o.name,
    season: o.season,
    occasion: o.occasion,
    notes: o.notes,
    ...image,
    favorite: o.favorite ? 1 : 0,
    created_at: o.createdAt,
    updated_at: o.updatedAt
  };
}

export function suggestionToExport(r: Row): ExportSuggestion {
  return {
    id: r.id,
    question: typeof r.question === 'string' ? r.question : null,
    suggestions: suggestionsFromJson(r.result),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export function suggestionToRow(s: ExportSuggestion): Record<string, unknown> {
  return {
    id: s.id,
    question: s.question,
    result: JSON.stringify(s.suggestions),
    created_at: s.createdAt,
    updated_at: s.updatedAt
  };
}

/** Settings keys that make up the profile (language is per device and stays out). */
export const PROFILE_KEYS = ['name', 'gender', 'skinTone', 'age'] as const;

export function profileFromSettings(
  rows: { key: string; value: unknown }[]
): Omit<ExportProfile, 'language'> {
  const get = (k: string) => rows.find((s) => s.key === k)?.value ?? null;
  const age = get('age');
  return {
    name: get('name') as string | null,
    gender: get('gender') as string | null,
    skinTone: get('skinTone') as string | null,
    age: age == null ? null : Number(age)
  };
}
