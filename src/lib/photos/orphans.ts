/** The files nothing points to: the ones to delete. `rows` are the `image_path` values found
 *  in the database (null for pieces without a photo). */
export function orphans(files: Iterable<string>, rows: Iterable<string | null | undefined>) {
  const used = new Set<string>();
  for (const r of rows) if (r) used.add(r);
  return [...files].filter((f) => !used.has(f));
}
