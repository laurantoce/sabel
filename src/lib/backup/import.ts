import { transaction } from '#lib/db/index.ts';
import { mergeOutfit, mergeRow } from '#lib/db/merge.ts';
import { setLanguage } from '#lib/i18n/index.svelte.ts';
import { savePhoto, sha256Hex, sweepPhotos } from '#lib/photos/index.ts';
import { parseExport } from './parse.ts';

export interface ImportCounts {
  garments: number;
  outfits: number;
  photos: number;
  skipped: number;
}

const MIME: Record<string, string> = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };

export async function importBackup(file: File): Promise<ImportCounts> {
  const { unzipSync, strFromU8 } = await import('fflate');
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new Error('Not a zip file');
  }
  if (!files['sabel.json']) throw new Error('sabel.json is missing from the zip');
  let json: unknown;
  try {
    json = JSON.parse(strFromU8(files['sabel.json']));
  } catch {
    throw new Error('sabel.json is not valid JSON');
  }
  const data = parseExport(json);

  // Old file name -> new file name (we re-encode to WebP, so the hash changes).
  const names = new Map<string, string | null>();
  let photos = 0;
  let skipped = 0;
  const wanted = new Set<string>();
  for (const x of [...data.garments, ...data.outfits]) if (x.photo) wanted.add(x.photo);
  for (const name of wanted) {
    const bytes = files[`photos/${name}`];
    let saved: string | null = null;
    if (bytes && (await sha256Hex(bytes)) === name.split('.')[0]) {
      try {
        saved = await savePhoto(new Blob([bytes as BlobPart], { type: MIME[name.split('.')[1]] }));
      } catch {
        saved = null;
      }
    }
    names.set(name, saved);
    if (saved) photos++;
    else skipped++;
  }
  const photoOf = (n: string | null) => (n ? (names.get(n) ?? null) : null);
  // A photo that could not be restored must not erase the one already on the device:
  // leave image_path out of the row, so an update keeps it and an insert gets null.
  const photoCol = (n: string | null) => {
    const saved = photoOf(n);
    return n && !saved ? {} : { image_path: saved };
  };

  let garments = 0;
  let outfits = 0;
  const { language, ...fields } = data.profile;
  try {
    await transaction(async (tx) => {
      for (const g of data.garments) {
        const r = await mergeRow(tx.select, 'garments', {
          id: g.id,
          name: g.name,
          category: g.category,
          color_hex: g.color?.hex ?? null,
          color_name: g.color?.name ?? null,
          brand: g.brand,
          purchase_date: g.purchase?.date ?? null,
          purchase_price: g.purchase?.price ?? null,
          ...photoCol(g.photo),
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
        });
        if (r !== 'ignored') garments++;
      }
      for (const o of data.outfits) {
        const r = await mergeOutfit(
          tx.select,
          {
            id: o.id,
            name: o.name,
            season: o.season,
            occasion: o.occasion,
            notes: o.notes,
            ...photoCol(o.photo),
            favorite: o.favorite ? 1 : 0,
            created_at: o.createdAt,
            updated_at: o.updatedAt
          },
          o.garmentIds
        );
        if (r !== 'ignored') outfits++;
      }
      for (const [key, value] of Object.entries(fields)) {
        if (value == null) continue;
        await mergeRow(
          tx.select,
          'settings',
          { key, value: String(value), updated_at: data.exportedAt },
          'key'
        );
      }
    });
  } finally {
    // Photos of rows that were ignored or rolled back have no owner now.
    await sweepPhotos({ all: true }).catch(() => {});
  }
  if (language) setLanguage(language);
  return { garments, outfits, photos, skipped };
}
