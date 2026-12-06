// Hand-written checks of what the model sent back. Models drift, so every field is optional
// except where an answer is useless without it, and nothing unknown is trusted.
import { AiFormatError, stripCodeFence } from './client.ts';
import { OCCASIONS, SEASONS } from '#lib/outfits/types.ts';

export interface Suggestion {
  title: string;
  garmentIds: string[];
  reasoning: string;
  season: string | null;
  occasion: string | null;
}

export interface GarmentAnalysis {
  name: string | null;
  category: string | null;
  subType: string | null;
  brand: string | null;
  colorName: string | null;
  occasion: string | null;
  material: { name: string; pct: number | null }[];
  purchasePrice: number | null;
  notes: string | null;
}

export interface OutfitMatch {
  garmentIds: string[];
  unmatched: string[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

/** The JSON object in a reply, tolerating a code fence or a sentence around it. */
export function parseJsonObject(raw: string): Obj {
  const body = stripCodeFence(raw);
  const attempts = [body];
  const from = body.indexOf('{');
  const to = body.lastIndexOf('}');
  if (from > 0 && to > from) attempts.push(body.slice(from, to + 1));
  for (const a of attempts) {
    try {
      const parsed: unknown = JSON.parse(a);
      if (isObj(parsed)) return parsed;
    } catch {
      // try the next form
    }
  }
  throw new AiFormatError('The answer was not a JSON object');
}

/** Ids in the answer that exist (in the order given, once each); numbers count as text. */
function knownIds(v: unknown, valid: Set<string>): string[] {
  if (!Array.isArray(v)) return [];
  const ids = v.filter((x) => typeof x === 'string' || typeof x === 'number').map(String);
  return [...new Set(ids)].filter((id) => valid.has(id));
}

/** Suggestions with at least two real garments; season and occasion only from the lists. */
export function parseSuggestions(raw: string, validIds: Set<string>): Suggestion[] {
  const data = parseJsonObject(raw);
  if (!Array.isArray(data.suggestions)) throw new AiFormatError('No suggestions in the answer');
  return data.suggestions.flatMap((item: unknown) => {
    if (!isObj(item)) return [];
    const garmentIds = knownIds(item.garment_ids, validIds);
    if (garmentIds.length < 2) return [];
    const season = text(item.season);
    const occasion = text(item.occasion);
    return [
      {
        title: text(item.title) ?? 'Outfit',
        garmentIds,
        reasoning: text(item.reasoning) ?? '',
        season: SEASONS.find((s) => s === season) ?? null,
        occasion: OCCASIONS.find((o) => o === occasion) ?? null
      }
    ];
  });
}

export function parseGarmentAnalysis(raw: string): GarmentAnalysis {
  const d = parseJsonObject(raw);
  const material = Array.isArray(d.material)
    ? d.material.flatMap((m: unknown) => {
        if (!isObj(m)) return [];
        const name = text(m.material ?? m.name);
        if (!name) return [];
        const pct = typeof m.pct === 'number' && Number.isFinite(m.pct) ? m.pct : null;
        return [
          {
            name: name.toLowerCase(),
            pct: pct === null ? null : Math.min(100, Math.max(0, Math.round(pct)))
          }
        ];
      })
    : [];
  const price = typeof d.purchase_price === 'number' ? d.purchase_price : Number(d.purchase_price);
  return {
    name: text(d.name),
    category: text(d.category),
    subType: text(d.sub_type),
    brand: text(d.brand),
    colorName: text(d.color_name),
    occasion: text(d.occasion),
    material,
    purchasePrice:
      d.purchase_price != null && d.purchase_price !== '' && Number.isFinite(price) && price >= 0
        ? price
        : null,
    notes: text(d.notes)
  };
}

export function parseOutfitMatch(raw: string, validIds: Set<string>): OutfitMatch {
  const d = parseJsonObject(raw);
  return {
    garmentIds: knownIds(d.matched_garment_ids, validIds),
    unmatched: Array.isArray(d.unmatched_descriptions)
      ? d.unmatched_descriptions.flatMap((s: unknown) => text(s) ?? [])
      : []
  };
}
