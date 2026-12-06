import { Capacitor } from '@capacitor/core';
import { select } from '#lib/db/index.ts';
import { lang } from '#lib/i18n/index.svelte.ts';
import { readPhoto } from '#lib/photos/index.ts';
import { garmentToExport, outfitToExport, profileFromSettings } from './entities.ts';
import type { ExportData, ExportGarment, ExportOutfit } from './parse.ts';

type Row = Record<string, any>;

export async function exportBackup(): Promise<Blob> {
  const [garmentRows, outfitRows, links, settings] = await Promise.all([
    select<Row>('SELECT * FROM garments ORDER BY created_at, id'),
    select<Row>('SELECT * FROM outfits ORDER BY created_at, id'),
    select<Row>('SELECT outfit_id, garment_id FROM outfit_garments'),
    select<{ key: string; value: unknown }>('SELECT key, value FROM settings')
  ]);
  // File name in OPFS is "<sha256>.webp", the same name the export uses.
  const photoNames = new Set<string>();
  const garments: ExportGarment[] = garmentRows.map(garmentToExport);
  const outfits: ExportOutfit[] = outfitRows.map((r) =>
    outfitToExport(
      r,
      links.filter((l) => l.outfit_id === r.id).map((l) => l.garment_id)
    )
  );
  for (const x of [...garments, ...outfits]) if (x.photo) photoNames.add(x.photo);
  const data: ExportData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: { ...profileFromSettings(settings), language: lang.current },
    garments,
    outfits
  };

  const { zip, strToU8 } = await import('fflate');
  const files: Record<string, any> = {
    'sabel.json': strToU8(JSON.stringify({ format: 'sabel', ...data }, null, 2))
  };
  for (const name of photoNames) {
    const blob = await readPhoto(name);
    if (blob) files[`photos/${name}`] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
  }
  const bytes = await new Promise<Uint8Array>((resolve, reject) =>
    zip(files, (err, out) => (err ? reject(err) : resolve(out)))
  );
  return new Blob([bytes as BlobPart], { type: 'application/zip' });
}

const backupName = () => `sabel-${new Date().toISOString().slice(0, 10)}.zip`;

/** Saves the backup: a download on the web, the system share sheet in the Android app (a WebView
 *  ignores `<a download>`). The Capacitor plugins load only there. */
export async function downloadBackup(blob: Blob): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share')
    ]);
    const { uri } = await Filesystem.writeFile({
      path: backupName(),
      data: await blobToBase64(blob),
      directory: Directory.Cache
    });
    // Closing the share sheet without choosing rejects; that is not a failure.
    await Share.share({ title: 'Sabel', url: uri, dialogTitle: 'Sabel' }).catch((e) => {
      if (!/cancel/i.test(String(e?.message ?? e))) throw e;
    });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = backupName();
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
