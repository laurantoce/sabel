// Validates sabel.json (see docs/export-format.md). Pure: no DOM, no database.
export const SUPPORTED_VERSION = 1;
export const PLACES = ['wardrobe', 'trying', 'home', 'gone'] as const;
export const GONE_HOW = ['sold', 'donated', 'gifted', 'thrown'] as const;
const PHOTO = /^[0-9a-f]{64}\.(webp|png|jpg)$/;

export interface ExportGarment {
  id: string;
  name: string | null;
  category: string;
  subType: string | null;
  color: { hex: string; name: string | null } | null;
  materials: { name: string; pct: number | null }[];
  brand: string | null;
  purchase: { date: string | null; price: number | null } | null;
  photo: string | null;
  sourceUrl: string | null;
  notes: string | null;
  occasion: string | null;
  place: (typeof PLACES)[number];
  gone: { on: string | null; how: (typeof GONE_HOW)[number] | null } | null;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExportOutfit {
  id: string;
  name: string;
  season: string | null;
  occasion: string | null;
  notes: string | null;
  photo: string | null;
  garmentIds: string[];
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExportProfile {
  name: string | null;
  language: 'en' | 'it' | null;
  gender: string | null;
  skinTone: string | null;
  age: number | null;
}

export interface ExportData {
  version: number;
  exportedAt: string;
  profile: ExportProfile;
  garments: ExportGarment[];
  outfits: ExportOutfit[];
}

type Obj = Record<string, unknown>;

function obj(v: unknown, where: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    throw new Error(`${where} must be an object`);
  return v as Obj;
}

function req(o: Obj, key: string, where: string): string {
  const v = o[key];
  if (typeof v !== 'string' || v === '') throw new Error(`${where}: missing required "${key}"`);
  return v;
}

function str(o: Obj, key: string, where: string): string | null {
  const v = o[key];
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') throw new Error(`${where}: "${key}" must be a string or null`);
  return v;
}

function num(o: Obj, key: string, where: string): number | null {
  const v = o[key];
  if (v === undefined || v === null) return null;
  if (typeof v !== 'number' || !Number.isFinite(v))
    throw new Error(`${where}: "${key}" must be a number or null`);
  return v;
}

function photo(o: Obj, where: string): string | null {
  const v = str(o, 'photo', where);
  if (v !== null && !PHOTO.test(v)) throw new Error(`${where}: bad photo name "${v}"`);
  return v;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], where: string, key: string): T {
  if (!allowed.includes(v as T))
    throw new Error(`${where}: "${key}" must be one of ${allowed.join(', ')} (got ${String(v)})`);
  return v as T;
}

function list(v: unknown, where: string): unknown[] {
  if (!Array.isArray(v)) throw new Error(`${where} must be a list`);
  return v;
}

export function parseGarment(raw: unknown, where: string): ExportGarment {
  const o = obj(raw, where);
  let color: ExportGarment['color'] = null;
  if (o.color != null) {
    const c = obj(o.color, `${where}.color`);
    color = { hex: req(c, 'hex', `${where}.color`), name: str(c, 'name', `${where}.color`) };
  }
  let purchase: ExportGarment['purchase'] = null;
  if (o.purchase != null) {
    const p = obj(o.purchase, `${where}.purchase`);
    purchase = {
      date: str(p, 'date', `${where}.purchase`),
      price: num(p, 'price', `${where}.purchase`)
    };
  }
  let gone: ExportGarment['gone'] = null;
  if (o.gone != null) {
    const g = obj(o.gone, `${where}.gone`);
    gone = {
      on: str(g, 'on', `${where}.gone`),
      how: g.how == null ? null : oneOf(g.how, GONE_HOW, `${where}.gone`, 'how')
    };
  }
  const materials = o.materials == null ? [] : list(o.materials, `${where}.materials`);
  const parsedMaterials = materials.map((m, j) => {
    const mw = `${where}.materials[${j}]`;
    const mo = obj(m, mw);
    return { name: req(mo, 'name', mw), pct: num(mo, 'pct', mw) };
  });
  return {
    id: req(o, 'id', where),
    name: str(o, 'name', where),
    category: req(o, 'category', where),
    subType: str(o, 'subType', where),
    color,
    materials: parsedMaterials,
    brand: str(o, 'brand', where),
    purchase,
    photo: photo(o, where),
    sourceUrl: str(o, 'sourceUrl', where),
    notes: str(o, 'notes', where),
    occasion: str(o, 'occasion', where),
    place: oneOf(o.place, PLACES, where, 'place'),
    gone,
    favorite: o.favorite === true,
    createdAt: req(o, 'createdAt', where),
    updatedAt: req(o, 'updatedAt', where)
  };
}

/** Links to garments not in `known` are dropped, not fatal. */
export function parseOutfit(raw: unknown, where: string, known: Set<string>): ExportOutfit {
  const o = obj(raw, where);
  const ids = list(o.garmentIds ?? [], `${where}.garmentIds`);
  return {
    id: req(o, 'id', where),
    name: req(o, 'name', where),
    season: str(o, 'season', where),
    occasion: str(o, 'occasion', where),
    notes: str(o, 'notes', where),
    photo: photo(o, where),
    garmentIds: ids.filter((g): g is string => typeof g === 'string' && known.has(g)),
    favorite: o.favorite === true,
    createdAt: req(o, 'createdAt', where),
    updatedAt: req(o, 'updatedAt', where)
  };
}

export function parseProfile(raw: unknown): ExportProfile {
  const p = obj(raw, 'profile');
  return {
    name: str(p, 'name', 'profile'),
    language: p.language === 'en' || p.language === 'it' ? p.language : null,
    gender: str(p, 'gender', 'profile'),
    skinTone: str(p, 'skinTone', 'profile'),
    age: num(p, 'age', 'profile')
  };
}

/** A past stylist suggestion set as it travels in sync (not part of backup zips). */
export interface ExportSuggestion {
  id: string;
  question: string | null;
  suggestions: {
    title: string;
    garmentIds: string[];
    reasoning: string;
    season: string | null;
    occasion: string | null;
  }[];
  createdAt: string;
  updatedAt: string;
}

export function parseSuggestion(raw: unknown, where: string): ExportSuggestion {
  const o = obj(raw, where);
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  return {
    id: req(o, 'id', where),
    question: str(o, 'question', where),
    suggestions: list(o.suggestions ?? [], `${where}.suggestions`).map((s) => {
      const so = s && typeof s === 'object' ? (s as Obj) : {};
      return {
        title: String(so.title ?? ''),
        garmentIds: strings(so.garmentIds),
        reasoning: String(so.reasoning ?? ''),
        season: typeof so.season === 'string' ? so.season : null,
        occasion: typeof so.occasion === 'string' ? so.occasion : null
      };
    }),
    createdAt: req(o, 'createdAt', where),
    updatedAt: req(o, 'updatedAt', where)
  };
}

export function parseExport(json: unknown): ExportData {
  const o = obj(json, 'sabel.json');
  if (o.format !== 'sabel') throw new Error('Not a Sabel export (format must be "sabel")');
  if (typeof o.version !== 'number' || !Number.isInteger(o.version) || o.version < 1)
    throw new Error('Missing or invalid "version"');
  if (o.version > SUPPORTED_VERSION)
    throw new Error(
      `Export version ${o.version} is newer than this app understands (${SUPPORTED_VERSION}). Update Sabel.`
    );
  const garments = list(o.garments, 'garments').map((g, i) => parseGarment(g, `garments[${i}]`));
  const known = new Set(garments.map((g) => g.id));
  return {
    version: o.version,
    exportedAt: req(o, 'exportedAt', 'sabel.json'),
    profile: parseProfile(o.profile == null ? {} : o.profile),
    garments,
    outfits: list(o.outfits, 'outfits').map((x, i) => parseOutfit(x, `outfits[${i}]`, known))
  };
}
