// The real database, network and photo files, for the browser.
import { exec, onWrite, select, transaction } from '#lib/db/index.ts';
import { loadGarments, garments } from '#lib/garments/store.svelte.ts';
import { loadOutfits, outfits } from '#lib/outfits/store.svelte.ts';
import { putPhoto, readPhoto, sweepPhotos } from '#lib/photos/index.ts';
import type { Deps } from './engine.ts';

export const db = { select, exec, transaction, onWrite };

export const deps: Deps = {
  db,
  fetch: (input, init) => fetch(input, init),
  photos: {
    read: readPhoto,
    put: putPhoto,
    sweep: () => sweepPhotos(),
    referenced: async () =>
      (
        await select<{ p: string }>(
          `SELECT image_path AS p FROM garments WHERE image_path IS NOT NULL
           UNION SELECT image_path FROM outfits WHERE image_path IS NOT NULL`
        )
      ).map((r) => r.p)
  },
  // Open lists reload; the others read the database when they open.
  refresh: () => {
    if (garments.loaded) void loadGarments();
    if (outfits.loaded) void loadOutfits();
  }
};
